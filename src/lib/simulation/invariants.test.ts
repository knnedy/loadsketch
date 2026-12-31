import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isAsyncEdge, orderGraph } from "./graph";
import {
  resolveGraph,
  type EdgeInput,
  type GraphInput,
  type NodeInput,
  type PresetKey,
} from "./presets";
import {
  DT,
  PROBE_SHARE,
  createState,
  rateBucketSize,
  count,
  step,
} from "./step";
import { relevantTo } from "./relevant";
import type { Frame, SimEdge, SimGraph, SimNode } from "./types";

const NUM_RUNS = 200;

const NODE_PRESETS: PresetKey[] = [
  "cache",
  "loadBalancer",
  "gateway",
  "compute",
  "database",
  "queue",
  "external",
];

interface Outage {
  ids: string[];
  from: number;
  length: number;
  // How many copies go down, or all of them.
  copies: number;
}

const nodeArb = fc.record({
  preset: fc.constantFrom(...NODE_PRESETS),
  capacity: fc.integer({ min: 1, max: 5000 }),
  instances: fc.integer({ min: 1, max: 4 }),
  buffer: fc.integer({ min: 0, max: 5000 }),
  hitPercent: fc.integer({ min: 0, max: 100 }),
  failPercent: fc.integer({ min: 0, max: 50 }),
  fanout: fc.constantFrom("all", "split"),
  timeoutMs: fc.constantFrom(0, 0, 200, 1000, 5000, 20_000),
  rateLimit: fc.constantFrom(0, 0, 0, 10, 100, 1000, 5000),
  rateBurst: fc.constantFrom(0, 0, 50, 500),
  atOnce: fc.constantFrom(0, 0, 1, 10, 200),
  latencyMs: fc.constantFrom(0, 5, 50, 800, 5000),
  passesOn: fc.boolean(),
  items: fc.constantFrom(0, 100, 10_000),
  oneWriter: fc.boolean(),
  partitions: fc.constantFrom(0, 0, 1, 3),
  most: fc.constantFrom(0, 0, 6),
});

const edgeArb = fc.record({
  from: fc.nat(100),
  to: fc.nat(100),
  mode: fc.constantFrom("sync", "async"),
  sharePercent: fc.integer({ min: 0, max: 100 }),
  retries: fc.constantFrom(0, 0, 1, 2, 3, 5),
  retryLimit: fc.constantFrom(0, 0, 0.1, 1),
  backoffMs: fc.integer({ min: 0, max: 2000 }),
  timeoutMs: fc.constantFrom(0, 30_000, 100, 1000),
  breakerThreshold: fc.constantFrom(0, 0, 0.3, 0.5, 0.9),
  breakerCooldownMs: fc.constantFrom(100, 1000, 5000),
});

const scenarioArb = fc
  .record({
    nodes: fc.array(nodeArb, { minLength: 1, maxLength: 7 }),
    edges: fc.array(edgeArb, { maxLength: 14 }),
    rps: fc.integer({ min: 1, max: 5000 }),
    loads: fc.array(fc.integer({ min: 0, max: 400 }), {
      minLength: 1,
      maxLength: 60,
    }),
    down: fc.array(fc.nat(100), { maxLength: 3 }),
    downFrom: fc.integer({ min: 1, max: 40 }),
    downFor: fc.integer({ min: 1, max: 30 }),
    copies: fc.constantFrom(0, 0, 1, 2),
    reading: fc.integer({ min: 0, max: 100 }),
  })
  .map(({ nodes, edges, rps, loads, down, downFrom, downFor, copies, reading }) => {
    const nodeInputs: NodeInput[] = [
      { id: "n0", preset: "client", overrides: { rps, reading: reading / 100 } },
      ...nodes.map((node, index) => ({
        id: `n${index + 1}`,
        preset: node.preset,
        defaults: { oneWriter: node.preset === "database" && node.oneWriter },
        overrides: {
          capacity: node.capacity,
          instances: node.instances,
          buffer: node.buffer,
          hitRatio: node.hitPercent / 100,
          failRate: node.failPercent / 100,
          fanout: node.fanout,
          timeoutMs: node.timeoutMs,
          rateLimit: node.rateLimit,
          rateBurst: node.rateBurst,
          atOnce: node.atOnce,
          latencyMs: node.latencyMs,
          passesOn: node.passesOn,
          items: node.items,
          partitions: node.preset === "queue" ? node.partitions : 0,
          maxInstances: node.preset === "compute" ? node.most : 0,
        },
      })),
    ];

    const edgeInputs = new Map<string, EdgeInput>();
    for (const edge of edges) {
      const a = edge.from % nodeInputs.length;
      const b = edge.to % nodeInputs.length;
      if (a === b) continue;
      // An async edge may point backwards, which is what makes loops.
      const forward = edge.mode === "sync" || a < b;
      const source = forward ? Math.min(a, b) : a;
      const target = forward ? Math.max(a, b) : b;
      const id = `n${source}-n${target}`;
      if (edgeInputs.has(id)) continue;
      edgeInputs.set(id, {
        id,
        source: `n${source}`,
        target: `n${target}`,
        mode: edge.mode,
        share: edge.sharePercent / 100,
        retries: edge.retries,
        retryLimit: edge.retryLimit,
        backoffMs: edge.backoffMs,
        timeoutMs: edge.timeoutMs,
        breakerThreshold: edge.breakerThreshold,
        breakerCooldownMs: edge.breakerCooldownMs,
      });
    }

    const input: GraphInput = {
      nodes: nodeInputs,
      edges: [...edgeInputs.values()],
    };
    const outage: Outage = {
      ids: [...new Set(down.map((index) => `n${index % nodeInputs.length}`))],
      from: downFrom,
      length: downFor,
      copies,
    };

    return { input, loads: loads.map((load) => load / 100), outage };
  });

function simulate(
  input: GraphInput,
  loads: number[],
  outage: Outage,
): { graph: SimGraph; frames: Frame[] } {
  const graph = resolveGraph(input);
  const ordered = orderGraph(graph);
  if (!ordered.ok) throw new Error(ordered.error);
  return { graph, frames: play(graph, ordered.order, loads, outage) };
}

function play(graph: SimGraph, order: string[], loads: number[], outage: Outage) {
  let state = createState();
  const frames: Frame[] = [];
  loads.forEach((load, index) => {
    const tick = index + 1;
    const active = tick >= outage.from && tick < outage.from + outage.length;
    const result = step(
      graph,
      order,
      state,
      load,
      new Set(active && !outage.copies ? outage.ids : []),
      new Map(active && outage.copies ? outage.ids.map((id) => [id, outage.copies]) : []),
    );
    state = result.state;
    frames.push(result.frame);
  });
  return frames;
}

function check(
  assertion: (graph: SimGraph, frames: Frame[], outage: Outage) => void,
) {
  fc.assert(
    fc.property(scenarioArb, ({ input, loads, outage }) => {
      const { graph, frames } = simulate(input, loads, outage);
      assertion(graph, frames, outage);
    }),
    { numRuns: NUM_RUNS },
  );
}

const tolerance = (...values: number[]) =>
  1e-6 * Math.max(1, ...values.map(Math.abs));

function expectClose(actual: number, expected: number) {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(
    tolerance(actual, expected),
  );
}

function expectNonNegative(value: number, slack = 1e-9) {
  expect(Number.isFinite(value)).toBe(true);
  expect(value).toBeGreaterThanOrEqual(-slack);
}

describe("engine invariants", () => {
  it("1. arrivals equal admitted plus dropped at every node", () => {
    check((_, frames) => {
      for (const frame of frames) {
        for (const node of Object.values(frame.nodes)) {
          expectClose(node.offered, node.admitted + node.dropped);
        }
      }
    });
  });

  it("2. each queue moves by admitted minus served minus timed out plus put back, and only what was put back goes beyond its buffer", () => {
    check((graph, frames) => {
      const buffers = new Map(
        graph.nodes.map((node) => [node.id, node.buffer]),
      );
      const previous = new Map<string, number>();

      for (const frame of frames) {
        for (const [id, node] of Object.entries(frame.nodes)) {
          const before = previous.get(id) ?? 0;
          expectClose(
            node.queue,
            before + (node.admitted - node.served - node.timedOut) * DT,
          );
          expect(node.queue).toBeGreaterThanOrEqual(0);
          const most = Math.max(buffers.get(id) ?? 0, before - node.served * DT);
          expect(node.queue).toBeLessThanOrEqual(most + tolerance(most));
          previous.set(id, node.queue + (node.returned ?? 0) * DT);
        }
      }
    });
  });

  it("3. nothing is negative and every fraction is between 0 and 1", () => {
    check((_, frames) => {
      for (const frame of frames) {
        for (const node of Object.values(frame.nodes)) {
          for (const value of Object.values(node)) {
            if (typeof value === "number") expectNonNegative(value);
          }
          expect(node.utilization).toBeLessThanOrEqual(1);
        }
        for (const edge of Object.values(frame.edges)) {
          expectNonNegative(edge.flow);
          expectNonNegative(edge.failed, tolerance(edge.flow));
          expect(edge.failed).toBeLessThanOrEqual(
            edge.flow + tolerance(edge.flow),
          );
        }
        for (const value of Object.values(frame.totals)) {
          expectNonNegative(value);
        }
      }
    });
  });

  it("4. goodput never exceeds generated load", () => {
    check((_, frames) => {
      for (const frame of frames) {
        const { goodput, generated } = frame.totals;
        expect(goodput).toBeLessThanOrEqual(generated + tolerance(generated));
      }
    });
  });

  it("5. the same input produces byte-identical frames", () => {
    fc.assert(
      fc.property(scenarioArb, ({ input, loads, outage }) => {
        const first = JSON.stringify(simulate(input, loads, outage).frames);
        const second = JSON.stringify(simulate(input, loads, outage).frames);
        expect(second).toBe(first);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("6. retries are part of each edge's flow, add up in the totals, and only run where a policy applies", () => {
    check((graph, frames) => {
      const roles = new Map(graph.nodes.map((node) => [node.id, node.role]));
      const inert = new Set(
        graph.edges
          .filter(
            (edge) =>
              roles.get(edge.source) !== "queue" &&
              (edge.retries === 0 || edge.mode === "async"),
          )
          .map((edge) => edge.id),
      );

      const jobs = new Set(
        graph.edges
          .filter((edge) => roles.get(edge.source) === "queue" && edge.share > 0)
          .map((edge) => edge.id),
      );

      for (const frame of frames) {
        let sum = 0;
        for (const [id, edge] of Object.entries(frame.edges)) {
          expectNonNegative(edge.retry);
          expect(edge.retry).toBeLessThanOrEqual(
            edge.flow + tolerance(edge.flow),
          );
          if (inert.has(id)) expect(edge.retry).toBe(0);
          if (jobs.has(id)) expect(edge.retry).toBe(edge.failed);
          sum += edge.retry;
        }
        expectClose(frame.totals.retries, sum);
      }
    });
  });

  it("7. timeouts only happen where a line and a timeout exist, and add up in the totals", () => {
    check((graph, frames) => {
      const queues = new Set(
        graph.nodes.filter(({ role }) => role === "queue").map(({ id }) => id),
      );
      // Jobs from a queue are put back, so they are not refused for good.
      const readers = new Set(
        graph.edges.filter(({ source }) => queues.has(source)).map(({ target }) => target),
      );
      const inert = new Set(
        graph.nodes
          .filter((node) => node.timeoutMs === 0 || node.buffer === 0)
          .map((node) => node.id),
      );

      for (const frame of frames) {
        let timedOut = 0;
        let refused = 0;
        let putBack = 0;
        for (const [id, node] of Object.entries(frame.nodes)) {
          if (inert.has(id)) expect(node.timedOut).toBe(0);
          timedOut += node.timedOut;
          refused += node.dropped + node.timedOut;
          if (readers.has(id)) putBack += node.dropped + node.timedOut;
        }
        expectClose(frame.totals.timedOut, timedOut);
        const gone = frame.totals.dropped + frame.totals.lost;
        // What fails after a hand-off is lost too, although nothing refused it.
        const failed = graph.edges
          .filter(({ mode }) => mode === "async")
          .reduce((sum, { id }) => sum + (frame.edges[id]?.failed ?? 0), 0);
        expect(gone).toBeLessThanOrEqual(refused + failed + tolerance(refused, failed));
        expect(gone).toBeGreaterThanOrEqual(refused - putBack - tolerance(refused));
      }
    });
  });

  it("8. breakers only exist where a policy applies, block only while open or probing, and move through valid states", () => {
    const allowed: Record<string, string[]> = {
      closed: ["closed", "open"],
      open: ["open", "half-open"],
      "half-open": ["half-open", "open", "closed"],
    };

    check((graph, frames) => {
      const roles = new Map(graph.nodes.map((node) => [node.id, node.role]));
      const inert = new Set(
        graph.edges
          .filter(
            (edge) =>
              edge.breakerThreshold === 0 ||
              edge.mode === "async" ||
              roles.get(edge.source) === "queue",
          )
          .map((edge) => edge.id),
      );
      const previous = new Map<string, string>();

      for (const frame of frames) {
        let blocked = 0;
        for (const [id, edge] of Object.entries(frame.edges)) {
          expectNonNegative(edge.blocked);
          blocked += edge.blocked;

          if (inert.has(id)) {
            expect(edge.breaker).toBe("off");
            expect(edge.blocked).toBe(0);
            continue;
          }

          expect(edge.breaker).not.toBe("off");
          if (edge.breaker === "closed") expect(edge.blocked).toBe(0);
          if (edge.breaker === "open") expect(edge.flow).toBe(0);
          if (edge.breaker === "half-open") {
            expectClose(edge.flow, (edge.flow + edge.blocked) * PROBE_SHARE);
          }

          const before = previous.get(id);
          if (before) expect(allowed[before]).toContain(edge.breaker);
          previous.set(id, edge.breaker);
        }
        expectClose(frame.totals.shortCircuited, blocked);
      }
    });
  });

  it("9. rate limits only act where one is set, never turn away more than arrived, admit no more than the bucket allows, and add up in the totals", () => {
    check((graph, frames) => {
      const limits = new Map(
        graph.nodes
          .filter((node) => node.role !== "source" && node.rateLimit > 0)
          .map((node) => [node.id, node]),
      );
      const admitted = new Map<string, number>();

      frames.forEach((frame, index) => {
        let throttled = 0;
        for (const [id, node] of Object.entries(frame.nodes)) {
          expectNonNegative(node.limited);
          expect(node.limited).toBeLessThanOrEqual(
            node.offered + tolerance(node.offered),
          );
          expect(node.limited).toBeLessThanOrEqual(
            node.dropped + tolerance(node.dropped),
          );
          throttled += node.limited;

          const limiter = limits.get(id);
          if (!limiter) {
            expect(node.limited).toBe(0);
            continue;
          }

          // Requests that go on without a cache never meet its limiter.
          if (limiter.passesOn && (node.down || node.lost)) continue;
          // Per tick, no more than a full bucket gets in. A killed node
          // refuses before its limiter sees anything.
          const entering =
            (node.offered - node.limited - node.unavailable) * DT;
          const bucket = rateBucketSize(limiter.rateLimit, limiter.rateBurst);
          expect(entering).toBeLessThanOrEqual(bucket + tolerance(bucket));

          // Over the run, no more than the starting bucket plus every refill.
          const total = (admitted.get(id) ?? 0) + entering;
          admitted.set(id, total);
          const ceiling = bucket + limiter.rateLimit * DT * (index + 1);
          expect(total).toBeLessThanOrEqual(ceiling + tolerance(ceiling));
        }
        expectClose(frame.totals.throttled, throttled);
      });
    });
  });

  it("10. a killed node refuses everything, serves and emits nothing, unless requests go on past it, and a client ignores the fault", () => {
    check((graph, frames, outage) => {
      const roles = new Map(graph.nodes.map((node) => [node.id, node.role]));
      const sources = new Map(
        graph.edges.map((edge) => [edge.id, edge.source]),
      );
      const ordered = orderGraph(graph);
      const looped = new Set(ordered.ok ? ordered.looped : []);
      const configs = new Map(graph.nodes.map((node) => [node.id, node]));
      const passing = new Set(
        graph.edges
          .filter((edge) => edge.share > 0 && configs.get(edge.source)?.passesOn)
          .filter((edge) => !isAsyncEdge(edge, configs.get(edge.source)))
          .map((edge) => edge.source),
      );

      frames.forEach((frame, index) => {
        const tick = index + 1;
        const active =
          tick >= outage.from && tick < outage.from + outage.length;

        for (const [id, node] of Object.entries(frame.nodes)) {
          const hit = active && outage.ids.includes(id) && roles.get(id) !== "source";
          // Losing some copies only takes it down when there are no others.
          if (outage.copies && hit && !node.down) {
            expect(node.lost).toBe(outage.copies);
            expect(node.unavailable).toBeLessThanOrEqual(node.dropped + tolerance(node.dropped));
            continue;
          }
          expect(node.down).toBe(hit);

          if (!hit) {
            if (outage.copies && outage.ids.includes(id)) continue;
            expect(node.unavailable).toBe(0);
            continue;
          }
          if (passing.has(id)) {
            expectClose(node.served, node.offered);
            expect(node.unavailable).toBe(0);
            expect(node.dropped).toBe(0);
            continue;
          }
          expectClose(node.admitted, 0);
          expectClose(node.served, 0);
          expectClose(node.utilization, 0);
          expectClose(node.limited, 0);
          expectClose(node.unavailable, node.offered);
          expect(node.unavailable).toBeLessThanOrEqual(
            node.dropped + tolerance(node.dropped),
          );
        }

        for (const [id, edge] of Object.entries(frame.edges)) {
          const source = frame.nodes[sources.get(id) ?? ""];
          if (!source?.down || passing.has(sources.get(id)!)) continue;
          // Work sent round a loop just before the outage still arrives.
          if (looped.has(id) && tick === outage.from) continue;
          expectClose(edge.flow, 0);
          expectClose(edge.retry, 0);
          expectClose(edge.blocked, 0);
        }
      });
    });
  });

  it("11. nothing a queue hands over is refused by its reader, and a queue hands over no more than it was given", () => {
    check((graph, frames) => {
      const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
      const into = new Map(graph.nodes.map(({ id }) => [id, [] as SimEdge[]]));
      for (const edge of graph.edges) into.get(edge.target)!.push(edge);
      const fed = graph.nodes.filter(({ id }) => {
        const edges = into.get(id)!;
        return (
          edges.length > 0 &&
          edges.every((edge) => nodes.get(edge.source)?.role === "queue")
        );
      });
      const readers = new Map<string, number>();
      for (const { source, share } of graph.edges) {
        if (share > 0) readers.set(source, (readers.get(source) ?? 0) + 1);
      }
      const moved = new Map<string, number>();
      const add = (key: string, value: number) =>
        moved.set(key, (moved.get(key) ?? 0) + value * DT);

      for (const frame of frames) {
        for (const { id } of fed) {
          const node = frame.nodes[id];
          expect(node.dropped).toBeLessThanOrEqual(tolerance(node.offered));
        }
        for (const [id, node] of Object.entries(frame.nodes)) {
          // With several readers, a message one has no room for still reaches
          // the others, so what counts is what got past the limiter.
          const alone = (readers.get(id) ?? 0) < 2;
          add(id, alone ? node.admitted : node.offered - node.limited - node.unavailable);
        }
        for (const edge of graph.edges) {
          const source = nodes.get(edge.source)!;
          if (source.role !== "queue") continue;
          // Jobs that failed are handed over again.
          add(edge.id, frame.edges[edge.id].flow - frame.edges[edge.id].retry);
          const most = (moved.get(source.id) ?? 0) * (1 - source.hitRatio);
          expect(moved.get(edge.id)!).toBeLessThanOrEqual(
            most * edgeShare(edge, source) + tolerance(most),
          );
        }
      }
    });
  });
});

describe("places and giving up", () => {
  it("never holds more requests than there are places, and only late answers are thrown away", () => {
    check((graph, frames) => {
      const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
      for (const frame of frames) {
        for (const [id, { held, places, copies, limit }] of Object.entries(frame.nodes)) {
          if (held === undefined || places === undefined) continue;
          expectNonNegative(held);
          const { atOnce, instances } = nodes.get(id)!;
          // Copies that are back but not used yet have no places either.
          if (limit === undefined) expect(places).toBe(atOnce * (copies ?? instances));
          else expect(places).toBeLessThanOrEqual(atOnce * (copies ?? instances));
          expect(held).toBeLessThanOrEqual(places + tolerance(places));
        }
        for (const edge of graph.edges) {
          const { late = 0, failed, flow } = frame.edges[edge.id];
          expectNonNegative(late);
          expect(late).toBeLessThanOrEqual(failed + tolerance(flow));
          if (edge.timeoutMs === 0) expect(late).toBe(0);
        }
      }
    });
  });
});

// Readers that share a queue can take each other's part.
const edgeShare = (edge: SimEdge, source: SimNode) =>
  source.fanout === "split" ? 1 : edge.share;

describe("a tick without response times", () => {
  it("does the same as the full step", () => {
    fc.assert(
      fc.property(scenarioArb, fc.boolean(), ({ input, loads, outage }, plain) => {
        // Without retries and breakers most of the work is left out.
        const edges = input.edges.map((edge) =>
          plain ? { ...edge, retries: 0, breakerThreshold: 0 } : edge,
        );
        const graph = resolveGraph({ ...input, edges });
        const ordered = orderGraph(graph);
        if (!ordered.ok) throw new Error(ordered.error);
        let state = createState();
        loads.forEach((load, i) => {
          const down = new Set(i >= outage.from ? outage.ids : []);
          const full = step(graph, ordered.order, state, load, down);
          const short = count(graph, ordered.order, state, load, down);
          expect(short.state).toEqual(full.state);
          expect(short.frame.totals).toEqual(full.frame.totals);
          expect(short.frame.edges).toEqual(full.frame.edges);
          state = short.state;
        });
      }),
      { numRuns: NUM_RUNS },
    );
  }, 20_000);
});

describe("the part of a design that matters to one component", () => {
  it("gives the same numbers there as the whole design", () => {
    fc.assert(
      fc.property(scenarioArb, fc.nat(100), ({ input, loads, outage }, pick) => {
        const { graph, frames } = simulate(input, loads, outage);
        const { id } = graph.nodes[pick % graph.nodes.length];
        const part = relevantTo(id, graph, outage.ids);
        const ordered = orderGraph(graph);
        if (!ordered.ok) throw new Error(ordered.error);
        const kept = new Set(part.nodes.map((node) => node.id));
        const alone = play(part, ordered.order.filter((each) => kept.has(each)), loads, outage);
        const numbers = (frame: Frame) => {
          const { offered, admitted, served, dropped, limited, timedOut, queue } = frame.nodes[id];
          const calls = graph.edges
            .filter((edge) => edge.target === id)
            .map((edge) => [frame.edges[edge.id].flow, frame.edges[edge.id].rejected]);
          return [offered, admitted, served, dropped, limited, timedOut, queue, calls];
        };
        expect(alone.map(numbers)).toEqual(frames.map(numbers));
      }),
      { numRuns: NUM_RUNS * 5 },
    );
  }, 20_000);
});
