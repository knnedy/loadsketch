import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { LoadProfile } from "./load-profile";
import { resolveGraph, type NodeOverrides } from "./presets";
import { findingsOf } from "./findings";
import { findSize, recordRun, sizesToTry } from "./recording";
import { simulateRequests } from "./reference/discrete-event";

const graphOf = (rps: number, overrides: NodeOverrides = {}) =>
  resolveGraph({
    nodes: [
      { id: "client", preset: "client", overrides: { rps } },
      {
        id: "api",
        preset: "compute",
        overrides: { capacity: 100, instances: 3, latencyMs: 50, buffer: 511, maxInstances: 20, ...overrides },
      },
    ],
    edges: [{ id: "e", source: "client", target: "api", mode: "sync" }],
  });
const step = (factor: number, startS = 60): LoadProfile => ({ kind: "step", startS, factor });

function play(rps: number, load: LoadProfile, overrides?: NodeOverrides, down?: [number, number]) {
  const outages = down ? [{ id: "api", from: down[0], until: down[1] }] : [];
  const run = recordRun(graphOf(rps, overrides), load, outages);
  const at = (second: number) => run.frames[second - 1].nodes.api;
  const changes: Record<number, number> = {};
  run.frames.forEach(({ nodes }, i) => {
    if (i && nodes.api.copies !== run.frames[i - 1].nodes.api.copies) changes[i + 1] = nodes.api.copies!;
  });
  return { run, at, changes };
}

describe("a component that adds copies by itself", () => {
  it("does nothing while it is about as busy as it should be", () => {
    const { changes, at } = play(210, { kind: "constant" });
    expect(changes).toEqual({});
    expect(at(300)).toMatchObject({ copies: 3, starting: 0 });
  });

  it("asks for copies at the next check, and has them once they have started", () => {
    const { at, changes } = play(200, step(3));
    expect(at(74).starting).toBe(0);
    // Three full copies at 70% busy each means five.
    expect(at(75)).toMatchObject({ copies: 3, starting: 0, utilization: 1 });
    expect(at(76)).toMatchObject({ copies: 3, starting: 2 });
    // Seeing only full copies, it can't tell yet that five won't do. Then it adds
    // too many while the line empties, and settles.
    expect(changes).toEqual({ 106: 5, 151: 8, 196: 10, 256: 9 });
    expect(at(300).dropped).toBe(0);
  });

  it("loses requests to a sudden jump, and none to a slow climb to the same traffic", () => {
    const lost = (load: LoadProfile) => {
      const { summary } = play(200, load).run;
      return summary!.dropped + summary!.lost;
    };
    expect(lost(step(3))).toBeGreaterThan(5000);
    expect(lost({ kind: "ramp", startS: 30, durationS: 240, from: 1, to: 3 })).toBeLessThan(1);
  });

  it("never adds more than four, or more than it has, at one check", () => {
    const { at } = play(5, step(50), { instances: 1, startupS: 200, targetBusy: 0.1, maxInstances: 100 });
    expect(at(76).starting).toBe(4);
    expect(at(300).starting! + at(300).copies!).toBeLessThanOrEqual(100);
  });

  it("stops at the most it may have", () => {
    const { at } = play(200, step(10), { maxInstances: 6 });
    expect(at(300)).toMatchObject({ copies: 6, starting: 0, utilization: 1 });
    expect(at(300).dropped).toBeGreaterThan(0);
  });

  it("goes back to the least once it has been quiet for long enough", () => {
    const spike: LoadProfile = { kind: "spike", startS: 0, durationS: 120, factor: 3 };
    const { at } = play(200, spike, { startupS: 5, quietS: 60 });
    expect(at(119).copies).toBeGreaterThanOrEqual(9);
    expect(at(170).copies).toBe(9);
    expect(at(210).copies).toBe(3);
    const slow = play(200, spike, { startupS: 5, quietS: 300 });
    const most = Math.max(...slow.run.frames.map(({ nodes }) => nodes.api.copies!));
    expect(slow.at(300).copies).toBe(most);
  });

  it("decides nothing while it is down", () => {
    const { at } = play(600, { kind: "constant" }, {}, [10, 100]);
    expect(at(99)).toMatchObject({ copies: 3, starting: 0, down: true });
    expect(at(125).starting).toBeGreaterThan(0);
  });

  it("leaves a fixed number of copies alone", () => {
    const { at } = play(200, step(3), { maxInstances: 0 });
    expect(at(300)).not.toHaveProperty("copies");
    expect(at(300).utilization).toBe(1);
  });

  it("takes a most below the least as the least", () => {
    expect(play(200, step(3), { maxInstances: 1 }).at(300).copies).toBe(3);
  });

  it("always stays between the least and the most", () => {
    const loads = fc.oneof(
      fc.record({ kind: fc.constant("spike" as const), startS: fc.nat(200), durationS: fc.integer({ min: 1, max: 200 }), factor: fc.nat(30) }),
      fc.record({ kind: fc.constant("ramp" as const), startS: fc.nat(200), durationS: fc.integer({ min: 1, max: 200 }), from: fc.nat(30), to: fc.nat(30) }),
    );
    const rules = fc.record({
      instances: fc.integer({ min: 1, max: 12 }),
      maxInstances: fc.integer({ min: 1, max: 60 }),
      targetBusy: fc.double({ min: 0.1, max: 1, noNaN: true }),
      startupS: fc.nat(90),
      quietS: fc.nat(300),
    });
    fc.assert(
      fc.property(loads, rules, fc.integer({ min: 0, max: 3000 }), (load, rule, rps) => {
        const { run } = play(rps, load, rule);
        const most = Math.max(rule.instances, rule.maxInstances);
        for (const { nodes } of run.frames) {
          const { copies, starting, queue } = nodes.api;
          expect(copies).toBeGreaterThanOrEqual(rule.instances);
          expect(starting).toBeGreaterThanOrEqual(0);
          expect(copies! + starting!).toBeLessThanOrEqual(most);
          expect(Number.isInteger(copies)).toBe(true);
          expect(Number.isFinite(queue)).toBe(true);
        }
      }),
      { numRuns: 25 },
    );
  });

  it("says why it still broke, and what would fix it", () => {
    const names = new Map([["api", "API"]]);
    const explain = (load: LoadProfile, overrides?: NodeOverrides) => {
      const { run } = play(200, load, overrides);
      const { problem } = findingsOf(run, names);
      const node = run.graph.nodes[1];
      const keys = sizesToTry(node, run.frames, true);
      return { why: problem?.why, keys, sizes: keys.map((key) => findSize(key, "api", run.graph, load)) };
    };
    const late = explain(step(3));
    expect(late.why).toEqual(expect.stringContaining("new ones take time to start"));
    expect(late.keys).toEqual(["instances"]);
    expect(late.sizes[0]).toBeGreaterThanOrEqual(6);

    const climb: LoadProfile = { kind: "ramp", startS: 30, durationS: 240, from: 1, to: 3 };
    const small = explain(climb, { maxInstances: 4 });
    expect(small.why).toBe("It gets up to 600/s. It already had its most, 4 copies, which can handle 400/s.");
    expect(small.keys).toEqual(["maxInstances", "instances"]);
    expect(small.sizes[0]).toBeGreaterThanOrEqual(6);
    expect(explain(step(3), { startupS: 300 }).why).toContain("No new copy was ready before the end.");
  });

  it("loses about as much as when every request is followed", () => {
    for (const [factor, startupS] of [[3, 30], [5, 30], [3, 60]]) {
      const { summary } = play(200, step(factor), { startupS }).run;
      const real = simulateRequests(graphOf(200, { startupS }), {
        seconds: 300,
        seed: 5,
        loadAt: (second) => (second >= 60 ? factor : 1),
      });
      expect(Math.abs(summary!.successRate - real.successRate)).toBeLessThan(0.05);
    }
  });
});
