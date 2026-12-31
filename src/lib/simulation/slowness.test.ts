import { describe, expect, it } from "vitest";
import { slownessOf, waitOf } from "./slowness";
import type { LatencyHop, LatencySummary } from "./summary";

const hop = (id: string, workMs: number, ownMs: number, utilization = 0.5): LatencyHop => ({
  id,
  workMs,
  ownMs,
  utilization,
});
const latency = (...path: LatencyHop[]): LatencySummary => ({
  meanMs: 1,
  p50: 1,
  p95: 1,
  p99: 1,
  peak: { p99: 1, at: 1 },
  path,
});

describe("why a request is slow", () => {
  it("names the step it spends the most time at", () => {
    expect(slownessOf(latency(hop("a", 5, 5), hop("b", 20, 21), hop("c", 1, 1)))!.slowest.id).toBe("b");
  });

  it("tells waiting for a turn from work that takes long", () => {
    const why = (workMs: number, ownMs: number) => slownessOf(latency(hop("a", workMs, ownMs, 0.96)))!.why;
    expect(why(20, 200)).toMatch(/^Most of that is waiting.*96% busy, so more room would make it faster/);
    expect(why(20, 30)).toMatch(/^Part of that is waiting/);
    expect(why(20, 21)).toMatch(/More room wouldn’t make it faster/);
  });

  it("never counts less than no waiting, and says nothing without a path", () => {
    expect(waitOf(hop("a", 5, 4.9999))).toBe(0);
    expect(slownessOf(latency())).toBeNull();
    expect(slownessOf(null)).toBeNull();
  });
});
