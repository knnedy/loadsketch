import { describe, expect, it } from "vitest";
import { orderGraph } from "../graph";
import { resolveGraph, type EdgeInput, type GraphInput, type NodeOverrides } from "../presets";
import { recordRun } from "../recording";
import type { Outage } from "../run-settings";
import { secondOf } from "../second";
import { createState, step } from "../step";
import { summarizeRun } from "../summary";
import type { Frame } from "../types";
import { loadFactorAt, STEADY, TICKS_PER_SECOND, type LoadProfile } from "../load-profile";
import { simulateRequests } from "./discrete-event";

const SECONDS = 300;
const WARMUP = 30;

interface Result {
  successRate: number;
  p50?: number;
  p95?: number;
  p99?: number;
}
// Everything compared here is kept, for the page that says how close we get.
const seen = new Map<string, { about: string; name: string; ours: Result; each: Result }>();
const digits = (value: number, count: number) => Number(value.toFixed(count));
const tidy = ({ successRate, p50, p95, p99 }: Result, times: boolean): Result => ({
  successRate: digits(successRate, 4),
  ...(times && { p50: digits(p50!, 1), p95: digits(p95!, 1), p99: digits(p99!, 1) }),
});
function saw(about: string, name: string, ours: Result, each: Result) {
  const times = !!ours.p50 && !!each.p50;
  seen.set(`${about}: ${name}`, { about, name, ours: tidy(ours, times), each: tidy(each, times) });
}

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
  const ticks: Frame[] = [];
  while (state.tick < SECONDS * 10) {
    const result = step(graph, ordered.order, state, 1);
    state = result.state;
    if (state.tick <= WARMUP * 10) continue;
    ticks.push(result.frame);
    if (state.tick % 10 === 0) frames.push(secondOf(ticks.splice(0)));
  }
  const summary = summarizeRun(frames, graph);
  if (!summary) throw new Error("The run produced no summary.");
  return { successRate: summary.successRate, latency: summary.latency, ...summary.latency };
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
  ])("on success rate: %s", (name, input) => {
    const [ours, each] = [flow(input), requests(input)];
    saw("load", name, ours, each);
    const difference = ours.successRate - each.successRate;
    expect(Math.abs(difference)).toBeLessThan(0.02);
  });

  it.each([
    ["one worker, 80% load", single(80, { latencyMs: 10 }), 0.1],
    ["ten workers, 50% load", single(50, { latencyMs: 100 }), 0.1],
    ["ten workers, 80% load", single(80, { latencyMs: 100 }), 0.1],
    ["ten workers, 95% load", single(95, { latencyMs: 100 }), 0.2],
    ["overload", single(150, { latencyMs: 100, buffer: 100 }), 0.2],
    ["a short line that is full", single(150, { latencyMs: 100, buffer: 20 }), 0.2],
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
  ])("on latency: %s", (name, input, share) => {
    const ours = flow(input);
    const estimate = ours.latency!;
    const measured = requests(input);
    saw("load", name, ours, measured);
    within(estimate.p50, measured.p50, share);
    within(estimate.p95, measured.p95, share);
  });
});

// Runs differ a lot there, so this only asks to be where they are.
describe("close to its limit the engine is where the runs are", () => {
  it.each([
    ["98%, one worker", single(98, { latencyMs: 10 })],
    ["98%, ten workers", single(98, { latencyMs: 100 })],
    ["100%, one worker", single(100, { latencyMs: 10 })],
    ["100%, ten workers", single(100, { latencyMs: 100 })],
  ])("%s", (_, input) => {
    const { latency } = flow(input);
    const runs = [1, 2, 3, 4, 5, 6].map((seed) => simulateRequests(resolveGraph(input), { seconds: SECONDS, seed }));
    for (const key of ["p50", "p95"] as const) {
      const times = runs.map((run) => run[key]);
      expect(latency![key]).toBeGreaterThan(Math.min(...times));
      expect(latency![key]).toBeLessThan(Math.max(...times));
    }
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
  ])("the engine agrees: %s", (name, input) => {
    const estimate = flow(input);
    const measured = requests(input);
    saw("calls", name, estimate, measured);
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
  ])("the engine agrees: %s", (name, input) => {
    const estimate = flow(input);
    const measured = simulateRequests(resolveGraph(input), { seconds: 90, warmupSeconds: WARMUP, seed: 7 });
    saw("full", name, estimate, measured);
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
  ])("the engine agrees on %s", (name, input) => {
    const ours = flow(input);
    const estimate = ours.latency!;
    const measured = requests(input);
    saw("groups", name, ours, measured);
    within(estimate.p50, measured.p50, 0.1);
    within(estimate.p95, measured.p95, 0.1);
    within(estimate.p99, measured.p99, 0.1);
  });
});

describe("trying again asks for the same thing", () => {
  const small: Part = ["db", { capacity: 30, latencyMs: 20, buffer: 100 }];
  const cache: Part = ["cache", { latencyMs: 1, hitRatio: 0.8 }];
  const again = { retries: 2, timeoutMs: 1000 };
  const more = (rps: number, input: GraphInput): GraphInput => {
    input.nodes[0].overrides = { rps };
    return input;
  };
  it.each([
    ["the caller tries again", more(200, design([["api", {}], cache, small], [["client", "api", { retries: 3 }], ["api", "cache"], ["cache", "db"]]))],
    ["the caller gives up and tries again", more(200, design([["api", {}], cache, small], [["client", "api", again], ["api", "cache"], ["cache", "db"]]))],
    [
      "everyone does, with two caches",
      more(400, design([["cdn", { hitRatio: 0.6 }], ["api", {}], cache, small], [["client", "cdn", again], ["cdn", "api", again], ["api", "cache", again], ["cache", "db", again]])),
    ],
    ["the database fails now and then", more(200, design([["api", {}], cache, ["db", { failRate: 0.3 }]], [["client", "api", { retries: 2 }], ["api", "cache"], ["cache", "db"]]))],
    ["some need a service that is full", design([["api", {}], ["pay", { capacity: 20, latencyMs: 50, buffer: 10 }]], [["client", "api", { retries: 3 }], ["api", "pay", { share: 0.4 }]])],
    [
      "four calls that some need",
      design(
        [["api", {}], ...["a", "b", "c", "d"].map((id): Part => [id, { capacity: 30, latencyMs: 100, buffer: 20 }])],
        [["client", "api", { retries: 3 }], ...["a", "b", "c", "d"].map((id): [string, string, Partial<EdgeInput>] => ["api", id, { share: 0.4 }])],
      ),
    ],
    ["half of it fails, with a limit on retries", design([["api", { failRate: 0.5 }]], [["client", "api", { retries: 3, retryLimit: 0.2 }]])],
    [
      "it is overloaded, with a limit on every link",
      more(200, design([["api", {}], cache, small], [["client", "api", { ...again, retryLimit: 0.1 }], ["api", "cache"], ["cache", "db", { ...again, retryLimit: 0.1 }]])),
    ],
  ])("the engine agrees when %s", (name, input) => {
    const estimate = flow(input);
    const measured = simulateRequests(resolveGraph(input), { seconds: 90, warmupSeconds: WARMUP, seed: 7 });
    saw("again", name, estimate, measured);
    expect(Math.abs(estimate.successRate - measured.successRate)).toBeLessThan(0.025);
    within(estimate.latency!.p50, measured.p50, 0.15);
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
  ])("the engine agrees when %s", (name, input) => {
    const graph = resolveGraph(input);
    const { summary } = recordRun(graph, { kind: "constant" }, outages);
    const runs = Array.from({ length: 16 }, (_, seed) =>
      simulateRequests(graph, { seconds: SECONDS, seed: seed + 1, outages }),
    );
    const measured = runs.reduce((sum, run) => sum + run.successRate, 0) / runs.length;
    saw("balancer", name, { successRate: summary!.successRate }, { successRate: measured });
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
  ])("the engine agrees when %s", (name, input) => {
    const graph = resolveGraph(input);
    const { summary } = recordRun(graph, { kind: "constant" }, outages);
    const runs = Array.from({ length: 3 }, (_, seed) =>
      simulateRequests(graph, { seconds: SECONDS, seed: seed + 1, outages }),
    );
    const measured = runs.reduce((sum, run) => sum + run.successRate, 0) / runs.length;
    saw("cache", name, { successRate: summary!.successRate }, { successRate: measured });
    expect(Math.abs(summary!.successRate - measured)).toBeLessThan(0.02);
  });
});

const loadOf = (load: LoadProfile) => (second: number) => loadFactorAt(load, Math.floor(second * TICKS_PER_SECOND));

// The average of several runs, because it depends on when the checks happen to come.
function agree(about: string, name: string, input: GraphInput, outages: Outage[] = [], runs = 6, most = 0.02, load = STEADY) {
  const graph = resolveGraph(input);
  const { summary } = recordRun(graph, load, outages);
  const measured = Array.from({ length: runs }, (_, seed) =>
    simulateRequests(graph, { seconds: SECONDS, seed: seed + 1, outages, loadAt: loadOf(load) }),
  );
  const rate = measured.reduce((sum, run) => sum + run.successRate, 0) / runs;
  saw(about, name, { successRate: summary!.successRate }, { successRate: rate });
  expect(Math.abs(summary!.successRate - rate)).toBeLessThan(most);
}

describe("a limit on retries lets a database recover", () => {
  const spiked = (retryLimit: number): GraphInput => ({
    nodes: [{ id: "client", preset: "client", overrides: { rps: 100 } }, { id: "db", preset: "database", overrides: { capacity: 200, latencyMs: 20, buffer: 600 } }],
    edges: [{ id: "on", source: "client", target: "db", mode: "sync", retries: 3, timeoutMs: 1000, retryLimit }],
  });
  const spike: LoadProfile = { kind: "spike", startS: 30, durationS: 30, factor: 3 };
  it.each([
    ["a spike with retries on a slow database", 0],
    ["the same spike with a limit on them", 0.1],
  ])("the engine agrees on %s", (name, retryLimit) => agree("again", name, spiked(retryLimit), [], 3, 0.025, spike));
});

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
  ])("the engine agrees when %s", (name, input, outages) => agree("copies", name, input, outages));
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
  ])("the engine agrees when %s", (name, input, outages) => agree("slow", name, input, outages));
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
  ])("the engine agrees when %s", (name, input, outages) => agree("database", name, input, outages, 3, 0.035));
});

describe("copies are added when traffic grows", () => {
  const growing = (startupS: number): GraphInput => ({
    nodes: [
      { id: "client", preset: "client", overrides: { rps: 200 } },
      { id: "api", preset: "compute", overrides: { capacity: 100, instances: 3, latencyMs: 50, buffer: 511, maxInstances: 20, startupS } },
    ],
    edges: [{ id: "e", source: "client", target: "api", mode: "sync" }],
  });

  it.each([
    ["three times the traffic", growing(30), 3],
    ["five times the traffic", growing(30), 5],
    ["new copies take a minute", growing(60), 3],
  ])("the engine agrees with %s", (name, input, factor) =>
    agree("scaling", name, input, [], 3, 0.05, { kind: "step", startS: 60, factor }));
});

// The same five minutes both ways, second by second.
describe("the page about the numbers", () => {
  const client = (rps: number) => ({ id: "client", preset: "client" as const, overrides: { rps } });
  const api = (overrides: NodeOverrides, id = "api") => ({ id, preset: "compute" as const, overrides: { capacity: 200, buffer: 100, latencyMs: 20, ...overrides } });
  const db = (overrides: NodeOverrides) => ({ id: "db", preset: "database" as const, overrides: { capacity: 400, latencyMs: 20, buffer: 100, ...overrides } });
  const link = (source: string, target: string): EdgeInput => ({ id: `${source}-${target}`, source, target, mode: "sync" });
  const runs: { id: string; input: GraphInput; load?: LoadProfile; outages?: Outage[] }[] = [
    {
      id: "spike",
      input: { nodes: [client(100), api({})], edges: [link("client", "api")] },
      load: { kind: "spike", startS: 60, durationS: 100, factor: 3 },
    },
    {
      id: "server",
      input: {
        nodes: [client(200), { id: "lb", preset: "loadBalancer", overrides: { noticeS: 15, returnS: 15 } }, api({ capacity: 150 }, "a"), api({ capacity: 150 }, "b")],
        edges: [link("client", "lb"), link("lb", "a"), link("lb", "b")],
      },
      outages: [{ id: "a", from: 60, until: 160 }],
    },
    {
      id: "slow",
      input: { nodes: [client(200), api({ capacity: 1000, atOnce: 100 }), db({})], edges: [link("client", "api"), link("api", "db")] },
      outages: [{ id: "db", from: 60, until: 160, slow: 5 }],
    },
    {
      id: "cache",
      input: {
        nodes: [client(200), api({ capacity: 2000 }), { id: "cache", preset: "cache", overrides: { hitRatio: 0.9, items: 4000 } }, db({ capacity: 100 })],
        edges: [link("client", "api"), link("api", "cache"), link("cache", "db")],
      },
      outages: [{ id: "cache", from: 60, until: 120 }],
    },
  ];

  it("shows what was measured here", async () => {
    const inPairs = (values: number[]) =>
      Array.from({ length: SECONDS / 2 }, (_, i) => Math.round((values[2 * i] + values[2 * i + 1]) / 2));
    const played = runs.map(({ id, input, load = STEADY, outages = [] }) => {
      const graph = resolveGraph(input);
      const { frames, summary } = recordRun(graph, load, outages);
      const each = simulateRequests(graph, {
        seconds: SECONDS,
        seed: 7,
        outages,
        loadAt: loadOf(load),
      });
      expect(Math.abs(summary!.successRate - each.successRate), id).toBeLessThan(0.02);
      return {
        id,
        ours: { successRate: digits(summary!.successRate, 4), answered: inPairs(frames.map(({ totals }) => totals.goodput)) },
        each: { successRate: digits(each.successRate, 4), answered: inPairs(each.answered) },
      };
    });
    // What averages can't show: with nowhere to wait, every small burst loses some.
    const burst = single(80, { latencyMs: 100, buffer: 0 });
    const bursts = { ours: digits(flow(burst).successRate, 3), each: digits(requests(burst).successRate, 3) };
    const lines = (items: object[]) => items.map((item) => `    ${JSON.stringify(item)}`).join(",\n");
    // After a change to the engine: pnpm vitest run discrete-event -u
    await expect(
      `{\n  "designs": [\n${lines([...seen.values()])}\n  ],\n  "runs": [\n${lines(played)}\n  ],\n  "bursts": ${JSON.stringify(bursts)}\n}\n`,
    ).toMatchFileSnapshot("./agreement.json");
  });
});
