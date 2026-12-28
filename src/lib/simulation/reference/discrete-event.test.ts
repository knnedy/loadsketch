import { describe, expect, it } from "vitest";
import { orderGraph } from "../graph";
import { resolveGraph, type EdgeInput, type GraphInput } from "../presets";
import { createState, step } from "../step";
import { summarizeRun } from "../summary";
import type { Frame } from "../types";
import { simulateRequests } from "./discrete-event";

const SECONDS = 300;
const WARMUP = 30;

function single(
  rps: number,
  overrides: Record<string, number>,
  edge: Partial<EdgeInput> = {},
): GraphInput {
  return {
    nodes: [
      { id: "client", preset: "client", overrides: { rps } },
      {
        id: "api",
        preset: "compute",
        overrides: { capacity: 100, buffer: 100_000, ...overrides },
      },
    ],
    edges: [
      { id: "e", source: "client", target: "api", mode: "sync", ...edge },
    ],
  };
}

function requests(input: GraphInput) {
  return simulateRequests(resolveGraph(input), {
    seconds: SECONDS,
    warmupSeconds: WARMUP,
    seed: 7,
  });
}

function flow(input: GraphInput) {
  const graph = resolveGraph(input);
  const ordered = orderGraph(graph);
  if (!ordered.ok) throw new Error(ordered.error);
  let state = createState();
  const frames: Frame[] = [];
  while (state.tick < SECONDS * 10) {
    const result = step(graph, ordered.order, state, 1);
    state = result.state;
    if (state.tick > WARMUP * 10 && state.tick % 10 === 0) {
      frames.push(result.frame);
    }
  }
  const summary = summarizeRun(frames, graph);
  if (!summary?.latency) throw new Error("The run produced no summary.");
  return { successRate: summary.successRate, latency: summary.latency };
}

const within = (actual: number, expected: number, share: number) =>
  expect(Math.abs(actual - expected) / expected).toBeLessThan(share);

describe("the reference matches queueing theory", () => {
  it("one worker: latency is exponential with mean 1 / (capacity - load)", () => {
    const result = requests(single(80, { latencyMs: 10 }));
    const meanMs = 1000 / (100 - 80);
    within(result.p50, meanMs * Math.log(2), 0.1);
    within(result.p95, meanMs * Math.log(20), 0.1);
  });

  it("ten workers and no line: Erlang's loss formula", () => {
    let blocked = 1;
    for (let k = 1; k <= 10; k++) blocked = (8 * blocked) / (k + 8 * blocked);
    const result = requests(single(80, { latencyMs: 100, buffer: 0 }));
    expect(1 - result.successRate).toBeCloseTo(blocked, 1);
  });

  it("gives the same result for the same seed", () => {
    const input = single(80, { latencyMs: 100 });
    expect(requests(input)).toEqual(requests(input));
  });
});

describe("the average-flow engine agrees with the reference", () => {
  it.each([
    ["light load", single(50, { latencyMs: 100 })],
    ["overload", single(150, { latencyMs: 100, buffer: 100 })],
    ["timeouts", single(130, { latencyMs: 100, buffer: 1000, timeoutMs: 500 })],
    [
      "failures with retries",
      single(50, { latencyMs: 100, failRate: 0.3 }, { retries: 3 }),
    ],
    ["a retry storm", single(120, { latencyMs: 100, buffer: 20 }, { retries: 3 })],
  ])("on success rate: %s", (_, input) => {
    const difference = flow(input).successRate - requests(input).successRate;
    expect(Math.abs(difference)).toBeLessThan(0.02);
  });

  it.each([
    ["one worker, 80% load", single(80, { latencyMs: 10 }), 0.1],
    ["ten workers, 50% load", single(50, { latencyMs: 100 }), 0.1],
    ["ten workers, 80% load", single(80, { latencyMs: 100 }), 0.1],
    ["ten workers, 95% load", single(95, { latencyMs: 100 }), 0.2],
    ["overload", single(150, { latencyMs: 100, buffer: 100 }), 0.2],
    [
      "timeouts",
      single(130, { latencyMs: 100, buffer: 1000, timeoutMs: 500 }),
      0.2,
    ],
    [
      "failures with retries",
      single(50, { latencyMs: 100, failRate: 0.3 }, { retries: 3 }),
      0.1,
    ],
    [
      "a retry storm",
      single(120, { latencyMs: 100, buffer: 20 }, { retries: 3 }),
      0.2,
    ],
  ])("on latency: %s", (_, input, share) => {
    const estimate = flow(input).latency;
    const measured = requests(input);
    within(estimate.p50, measured.p50, share);
    within(estimate.p95, measured.p95, share);
  });
});

type Part = [id: string, overrides: Record<string, number>];

// Everything has plenty of room, so only the paths make a difference.
const design = (parts: Part[], links: [string, string, Partial<EdgeInput>?][]): GraphInput => ({
  nodes: [
    { id: "client", preset: "client", overrides: { rps: 100 } },
    ...parts.map(([id, overrides]) => ({
      id,
      preset: "compute" as const,
      overrides: { capacity: 1000, buffer: 100_000, ...overrides },
    })),
  ],
  edges: links.map(([source, target, extra]) => ({
    id: `${source}-${target}`,
    source,
    target,
    mode: "sync",
    ...extra,
  })),
});

const cached = (hitRatio: number) =>
  design(
    [
      ["api", { latencyMs: 20 }],
      ["cache", { latencyMs: 2, hitRatio }],
      ["db", { latencyMs: 200 }],
    ],
    [["client", "api"], ["api", "cache"], ["cache", "db"]],
  );

describe("some requests are much faster than others", () => {
  it.each([
    ["a cache that answers half", cached(0.5)],
    ["a cache that answers 95%", cached(0.95)],
    ["a cache that answers nearly all", cached(0.995)],
    [
      "a cache behind a cache",
      design(
        [
          ["cdn", { latencyMs: 5, hitRatio: 0.6 }],
          ["api", { latencyMs: 20 }],
          ["cache", { latencyMs: 2, hitRatio: 0.8 }],
          ["db", { latencyMs: 300 }],
        ],
        [["client", "cdn"], ["cdn", "api"], ["api", "cache"], ["cache", "db"]],
      ),
    ],
    [
      "a fast and a slow server",
      design(
        [
          ["lb", { latencyMs: 1, capacity: 10_000 }],
          ["fast", { latencyMs: 10 }],
          ["slow", { latencyMs: 400 }],
        ],
        [["client", "lb"], ["lb", "fast", { share: 0.5 }], ["lb", "slow", { share: 0.5 }]],
      ),
    ],
    [
      "three calls at the same time",
      design(
        [["api", { latencyMs: 5 }], ["a", { latencyMs: 100 }], ["b", { latencyMs: 100 }], ["c", { latencyMs: 100 }]],
        [["client", "api"], ["api", "a"], ["api", "b"], ["api", "c"]],
      ),
    ],
    [
      "a slow call that some requests make",
      design(
        [["api", { latencyMs: 10 }], ["slow", { latencyMs: 300 }], ["fast", { latencyMs: 30 }]],
        [["client", "api"], ["api", "slow", { share: 0.3 }], ["api", "fast"]],
      ),
    ],
    [
      "a long wait before trying again",
      design(
        [["api", { latencyMs: 20, failRate: 0.3 }]],
        [["client", "api", { retries: 3, backoffMs: 500 }]],
      ),
    ],
  ])("the engine agrees on %s", (_, input) => {
    const estimate = flow(input).latency;
    const measured = requests(input);
    within(estimate.p50, measured.p50, 0.1);
    within(estimate.p95, measured.p95, 0.1);
    within(estimate.p99, measured.p99, 0.1);
  });
});
