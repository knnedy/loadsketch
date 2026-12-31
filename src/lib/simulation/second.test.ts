import { describe, expect, it } from "vitest";
import { resolveGraph } from "./presets";
import { recordRun } from "./recording";
import { secondOf } from "./second";
import type { EdgeFrame, Frame, NodeFrame } from "./types";

const node: NodeFrame = {
  offered: 100, admitted: 100, served: 100, dropped: 0, limited: 0, unavailable: 0, timedOut: 0, down: false,
  queue: 0, utilization: 0.5, success: 1, latencyMs: 10, latencyVariance: 100, ownLatencyMs: 10,
};
const edge: EdgeFrame = { flow: 100, retry: 0, blocked: 0, breaker: "off", failed: 0, rejected: 0 };
const totals = { generated: 100, goodput: 100, dropped: 0, lost: 0, retries: 0, timedOut: 0, shortCircuited: 0, throttled: 0 };
const tick = (t: number, now: Partial<NodeFrame> = {}, call: Partial<EdgeFrame> = {}, all = {}): Frame => ({
  t, nodes: { a: { ...node, ...now } }, edges: { e: { ...edge, ...call } }, totals: { ...totals, ...all },
});

describe("one second out of its ticks", () => {
  it("is the same as any of them when nothing changes", () => {
    expect(secondOf([tick(1), tick(1)])).toEqual(tick(1));
  });

  it("counts a wave that the last tick misses", () => {
    const wave = tick(0.9, { offered: 300, served: 200, dropped: 100 }, { flow: 300, retry: 200, late: 40 }, { retries: 200, goodput: 0 });
    const { nodes, edges, totals: all } = secondOf([wave, tick(1)]);
    expect(nodes.a).toMatchObject({ offered: 200, served: 150, dropped: 50 });
    expect(edges.e).toMatchObject({ flow: 200, retry: 100, late: 20 });
    expect(all).toMatchObject({ retries: 100, goodput: 50, generated: 100 });
  });

  it("weighs how requests end by how many there were", () => {
    const bad = tick(0.9, { offered: 300, success: 0 });
    expect(secondOf([bad, tick(1)]).nodes.a.success).toBeCloseTo(0.25);
    expect(secondOf([tick(0.9, { offered: 0 }), tick(1, { offered: 0, success: 0.4 })]).nodes.a.success).toBe(0.4);
  });

  it("keeps lines and response times as they are at the end", () => {
    const now = secondOf([tick(0.9, { queue: 90, latencyMs: 0 }), tick(1, { queue: 20, latencyMs: 30 })]);
    expect(now.t).toBe(1);
    expect(now.nodes.a).toMatchObject({ queue: 20, latencyMs: 30 });
  });

  // Retries that come back once a second always miss the same tick.
  it("adds up in a run with retries in waves", () => {
    const { frames } = recordRun(
      resolveGraph({
        nodes: [
          { id: "client", preset: "client", overrides: { rps: 60 } },
          { id: "api", preset: "compute", overrides: { capacity: 100, buffer: 511, latencyMs: 20 } },
        ],
        edges: [{ id: "e", source: "client", target: "api", mode: "sync", retries: 1, timeoutMs: 1000, backoffMs: 100 }],
      }),
      { kind: "spike", startS: 60, durationS: 60, factor: 3 },
    );
    const last = frames.slice(-20);
    const mean = (pick: (now: NodeFrame) => number) => last.reduce((sum, { nodes }) => sum + pick(nodes.api), 0) / last.length;
    expect(mean((now) => now.admitted)).toBeCloseTo(mean((now) => now.served), 0);
    expect(mean((now) => now.offered)).toBeGreaterThan(110);
  });
});
