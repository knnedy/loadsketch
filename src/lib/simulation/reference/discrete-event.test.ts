import { describe, expect, it } from "vitest";
import { orderGraph } from "../graph";
import { resolveGraph, type EdgeInput, type GraphInput, type NodeOverrides } from "../presets";
import { recordRun } from "../recording";
import type { Outage } from "../run-settings";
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
  if (!summary) throw new Error("The run produced no summary.");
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
    const estimate = flow(input).latency!;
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

const behind = (rps: number, api: Record<string, number>, db: Record<string, number>, link: Partial<EdgeInput> = {}) => {
  const input = design(
    [["api", { latencyMs: 20, buffer: 100, ...api }], ["db", { capacity: 5000, ...db }]],
    [["client", "api"], ["api", "db", link]],
  );
  input.nodes[0].overrides = { rps };
  return input;
};

describe("slow calls keep a server busy, and callers give up", () => {
  it.each([
    ["a slow database fills the server in front", behind(100, { atOnce: 100 }, { latencyMs: 2000 })],
    ["85% of the places are taken", behind(100, { atOnce: 50 }, { latencyMs: 400 })],
    ["a full database and few places", behind(100, { atOnce: 50 }, { latencyMs: 50, capacity: 80, buffer: 1000 })],
    ["some calls take too long", behind(100, {}, { latencyMs: 300 }, { timeoutMs: 500 })],
    ["and are tried again", behind(100, {}, { latencyMs: 300 }, { timeoutMs: 500, retries: 2 })],
    ["no answer is in time any more", behind(100, {}, { latencyMs: 50, capacity: 80, buffer: 1000 }, { timeoutMs: 1000 })],
    ["retries keep a database down that had room", behind(70, {}, { latencyMs: 100, capacity: 80, buffer: 1000 }, { timeoutMs: 150, retries: 3 })],
    ["slow functions, below their limit", behind(150, { atOnce: 0 }, { latencyMs: 500, atOnce: 100, buffer: 0 })],
    ["slow functions, above their limit", behind(400, { atOnce: 0 }, { latencyMs: 500, atOnce: 100, buffer: 0 })],
  ])("the engine agrees: %s", (_, input) => {
    const estimate = flow(input);
    const measured = requests(input);
    expect(Math.abs(estimate.successRate - measured.successRate)).toBeLessThan(0.025);
    if (measured.succeeded === 0) return;
    within(estimate.latency!.p50, measured.p50, 0.15);
    within(estimate.latency!.p95, measured.p95, 0.15);
  });
});

// What everyone waits for is full, so the lines in front of it decide the times.
const full = (parts: Part[], links: [string, string, Partial<EdgeInput>?][]): GraphInput => {
  const input = design(parts.map(([id, set]) => [id, { capacity: 5000, buffer: 100, latencyMs: 20, ...set }]), links);
  input.nodes[0].overrides = { rps: 1500 };
  return input;
};
const db: Part = ["db", { capacity: 1000, buffer: 1000 }];
const halfDb: Part = ["db", { capacity: 500, buffer: 1000 }];

describe("a server can't have more calls waiting than it has places", () => {
  it.each([
    ["one server", full([["api", { atOnce: 60 }], db], [["client", "api"], ["api", "db"]])],
    ["just enough places", full([["api", { atOnce: 44 }], db], [["client", "api"], ["api", "db"]])],
    ["more places than fit in the line", full([["api", { atOnce: 400 }], ["db", { capacity: 1000 }]], [["client", "api"], ["api", "db"]])],
    [
      "through a cache",
      full([["api", { atOnce: 100 }], ["cache", { latencyMs: 2, hitRatio: 0.5 }], halfDb], [["client", "api"], ["api", "cache"], ["cache", "db"]]),
    ],
    [
      "two servers behind each other",
      full([["web", { atOnce: 200 }], ["api", { atOnce: 60 }], db], [["client", "web"], ["web", "api"], ["api", "db"]]),
    ],
    [
      "the first of the two is small",
      full([["web", { atOnce: 80 }], ["api", { atOnce: 100 }], db], [["client", "web"], ["web", "api"], ["api", "db"]]),
    ],
    [
      "beside a slow call",
      full([["api", { atOnce: 150 }], db, ["slow", { latencyMs: 60 }]], [["client", "api"], ["api", "db"], ["api", "slow"]]),
    ],
    ["only half of them call it", full([["api", { atOnce: 80 }], halfDb], [["client", "api"], ["api", "db", { share: 0.5 }]])],
  ])("the engine agrees: %s", (_, input) => {
    const estimate = flow(input);
    const measured = simulateRequests(resolveGraph(input), { seconds: 90, warmupSeconds: WARMUP, seed: 7 });
    expect(Math.abs(estimate.successRate - measured.successRate)).toBeLessThan(0.02);
    within(estimate.latency!.p50, measured.p50, 0.1);
    within(estimate.latency!.p95, measured.p95, 0.1);
  });
});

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
    const estimate = flow(input).latency!;
    const measured = requests(input);
    within(estimate.p50, measured.p50, 0.1);
    within(estimate.p95, measured.p95, 0.1);
    within(estimate.p99, measured.p99, 0.1);
  });
});

// How many requests fail depends on when the checks happen to come, so this
// looks at several runs.
describe("a load balancer stops using a server that is down", () => {
  const servers = (capacity: number, noticeS: number, returnS: number, takesOver = true): GraphInput => ({
    nodes: [
      { id: "client", preset: "client", overrides: { rps: 100 } },
      { id: "lb", preset: "loadBalancer", overrides: { noticeS, returnS, takesOver } },
      ...["a", "b"].map((id) => ({ id, preset: "compute" as const, overrides: { capacity, buffer: 50, latencyMs: 20 } })),
    ],
    edges: [
      { id: "in", source: "client", target: "lb", mode: "sync" },
      ...["a", "b"].map((id) => ({ id, source: "lb", target: id, mode: "sync" as const })),
    ],
  });
  const outages = [{ id: "a", from: 60, until: 160 }];

  it.each([
    ["it notices in 5 seconds", servers(500, 5, 5)],
    ["it notices in 45 seconds and waits longer to go back", servers(500, 45, 135)],
    ["the one that is left is overloaded", servers(70, 15, 15)],
    ["nobody takes over", servers(500, 15, 15, false)],
  ])("the engine agrees when %s", (_, input) => {
    const graph = resolveGraph(input);
    const { summary } = recordRun(graph, { kind: "constant" }, outages);
    const runs = Array.from({ length: 16 }, (_, seed) =>
      simulateRequests(graph, { seconds: SECONDS, seed: seed + 1, outages }),
    );
    const measured = runs.reduce((sum, run) => sum + run.successRate, 0) / runs.length;
    expect(Math.abs(summary!.successRate - measured)).toBeLessThan(0.01);
  });
});

describe("a cache goes down and comes back empty", () => {
  const shop = (cache: NodeOverrides, db: NodeOverrides, link: Partial<EdgeInput> = {}): GraphInput => ({
    nodes: [
      { id: "client", preset: "client", overrides: { rps: 200 } },
      { id: "api", preset: "compute", overrides: { capacity: 2000, buffer: 500 } },
      { id: "cache", preset: "cache", overrides: { hitRatio: 0.9, items: 4000, ...cache } },
      { id: "db", preset: "database", overrides: { capacity: 1000, buffer: 100, latencyMs: 20, ...db } },
    ],
    edges: [
      { id: "in", source: "client", target: "api", mode: "sync", ...link },
      { id: "look", source: "api", target: "cache", mode: "sync" },
      { id: "miss", source: "cache", target: "db", mode: "sync" },
    ],
  });
  const outages = [{ id: "cache", from: 60, until: 120 }];

  it.each([
    ["the database can take it", shop({}, {})],
    ["requests fail without it", shop({ passesOn: false }, {})],
    ["the database is too small until it is full again", shop({}, { capacity: 100 })],
    ["filling is slow, because the database fails most of it", shop({ items: 8000 }, { capacity: 50 })],
    ["callers try again and make it worse", shop({}, { capacity: 100 }, { retries: 2 })],
  ])("the engine agrees when %s", (_, input) => {
    const graph = resolveGraph(input);
    const { summary } = recordRun(graph, { kind: "constant" }, outages);
    const runs = Array.from({ length: 3 }, (_, seed) =>
      simulateRequests(graph, { seconds: SECONDS, seed: seed + 1, outages }),
    );
    const measured = runs.reduce((sum, run) => sum + run.successRate, 0) / runs.length;
    expect(Math.abs(summary!.successRate - measured)).toBeLessThan(0.02);
  });
});

// The average of several runs, because it depends on when the checks happen to come.
function agree(input: GraphInput, outages: Outage[] = [], runs = 6, most = 0.02) {
  const graph = resolveGraph(input);
  const { summary } = recordRun(graph, { kind: "constant" }, outages);
  const measured = Array.from({ length: runs }, (_, seed) =>
    simulateRequests(graph, { seconds: SECONDS, seed: seed + 1, outages }),
  );
  const rate = measured.reduce((sum, run) => sum + run.successRate, 0) / runs;
  expect(Math.abs(summary!.successRate - rate)).toBeLessThan(most);
}

describe("some copies go down", () => {
  const servers = (api: NodeOverrides, lb: NodeOverrides = {}): GraphInput => ({
    nodes: [
      { id: "client", preset: "client", overrides: { rps: 150 } },
      { id: "lb", preset: "loadBalancer", overrides: lb },
      { id: "api", preset: "compute", overrides: { instances: 3, capacity: 200, buffer: 50, ...api } },
    ],
    edges: [
      { id: "in", source: "client", target: "lb", mode: "sync" },
      { id: "on", source: "lb", target: "api", mode: "sync" },
    ],
  });
  const cached: GraphInput = {
    nodes: [
      { id: "client", preset: "client", overrides: { rps: 200 } },
      { id: "api", preset: "cache", overrides: { instances: 3, hitRatio: 0.9, items: 4000 } },
      { id: "db", preset: "database", overrides: { capacity: 60, buffer: 50, latencyMs: 20 } },
    ],
    edges: [
      { id: "in", source: "client", target: "api", mode: "sync" },
      { id: "miss", source: "api", target: "db", mode: "sync" },
    ],
  };
  const lost = (copies: number) => [{ id: "api", from: 60, until: 160, copies }];

  it.each([
    ["the others can take it", servers({}), lost(1)],
    ["it takes long to notice", servers({}, { noticeS: 45, returnS: 135 }), lost(1)],
    ["the others are overloaded", servers({ capacity: 60, latencyMs: 50 }), lost(1)],
    ["only one is left", servers({ capacity: 100 }), lost(2)],
    ["they are copies of a cache", cached, lost(1)],
  ])("the engine agrees when %s", (_, input, outages) => agree(input, outages));
});

describe("a component gets slow for a while", () => {
  const chain = (rps: number, api: NodeOverrides, db: NodeOverrides, edge: Partial<EdgeInput> = {}): GraphInput => ({
    nodes: [
      { id: "client", preset: "client", overrides: { rps } },
      { id: "api", preset: "compute", overrides: { capacity: 1000, latencyMs: 10, atOnce: 100, buffer: 50, ...api } },
      { id: "db", preset: "database", overrides: { capacity: 400, latencyMs: 20, buffer: 100, ...db } },
    ],
    edges: [
      { id: "in", source: "client", target: "api", mode: "sync" },
      { id: "on", source: "api", target: "db", mode: "sync", ...edge },
    ],
  });
  const slow = (id: string, times: number) => [{ id, from: 60, until: 160, slow: times }];

  it.each([
    ["it still keeps up", chain(100, {}, {}), slow("db", 3)],
    ["it can't keep up", chain(200, {}, {}), slow("db", 5)],
    ["its callers fill up first", chain(200, { atOnce: 20, buffer: 0 }, {}), slow("db", 5)],
    ["callers give up", chain(100, {}, {}, { timeoutMs: 500 }), slow("db", 3)],
    ["the server itself is slow", chain(200, {}, {}), slow("api", 8)],
  ])("the engine agrees when %s", (_, input, outages) => agree(input, outages));
});

// One that is far too small refuses more writes than reads. The engine treats them alike.
describe("copies of a database only share the reading", () => {
  const replicated = (reading: number, instances: number, rps: number, cache = 0): GraphInput => ({
    nodes: [
      { id: "client", preset: "client", overrides: { rps, reading } },
      { id: "cache", preset: "cache", overrides: { hitRatio: cache, items: 4000 } },
      { id: "db", preset: "database", defaults: { oneWriter: true }, overrides: { instances, capacity: 100, buffer: 60, latencyMs: 20 } },
    ],
    edges: [
      { id: "in", source: "client", target: "cache", mode: "sync" },
      { id: "on", source: "cache", target: "db", mode: "sync" },
    ],
  });

  it.each([
    ["nearly everything reads", replicated(0.95, 3, 400), []],
    ["half of it reads", replicated(0.5, 2, 200), []],
    ["nothing reads", replicated(0, 3, 150), []],
    ["a cache already answered most of the reading", replicated(0.9, 3, 900, 0.8), []],
    ["the cache goes down", replicated(0.9, 3, 350, 0.8), [{ id: "cache", from: 60, until: 120 }]],
    ["a copy goes down", replicated(0.9, 3, 200), [{ id: "db", from: 60, until: 160, copies: 1 }]],
  ])("the engine agrees when %s", (_, input, outages) => agree(input, outages, 3, 0.035));
});
