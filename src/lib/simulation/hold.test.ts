import { describe, expect, it } from "vitest";
import { heldAfter, mostToStart, placesOf } from "./hold";
import { resolveNode } from "./presets";

describe("places", () => {
  it("settles at the rate times the time each one takes (Little's law)", () => {
    let held = 0;
    for (let i = 0; i < 200; i++) held = heldAfter(held, 10, 2, 0.1);
    expect(held).toBeCloseTo(100 * 2, 1);
  });

  it("never goes over the number of places, and ends at places per second held", () => {
    let held = 0;
    let started = 0;
    for (let i = 0; i < 300; i++) {
      started = Math.min(100, mostToStart(held, 50, 2, 0.1));
      held = heldAfter(held, started, 2, 0.1);
      expect(held).toBeLessThanOrEqual(50 + 1e-9);
    }
    expect(started / 0.1).toBeCloseTo(50 / 2, 6);
  });

  it("does not hold back what takes no time, or has no limit", () => {
    expect(mostToStart(0, 10, 0, 0.1)).toBe(Infinity);
    expect(mostToStart(500, Infinity, 2, 0.1)).toBe(Infinity);
    expect(mostToStart(80, 50, 1000, 0.1)).toBe(0);
  });

  it("is counted for each copy, and only where something is handled", () => {
    const compute = resolveNode({ id: "a", preset: "compute", overrides: { atOnce: 20 } });
    expect(placesOf(compute, 3)).toBe(60);
    expect(placesOf(resolveNode({ id: "a", preset: "compute" }), 3)).toBe(Infinity);
    const queue = resolveNode({ id: "q", preset: "queue", overrides: { atOnce: 20 } });
    expect(placesOf(queue, 1)).toBe(Infinity);
  });

  it("grows with a bigger server, unless someone sets it", () => {
    const defaults = { capacity: 200, latencyMs: 50, atOnce: 10 };
    const of = (overrides: Record<string, number>) =>
      resolveNode({ id: "a", preset: "compute", defaults, overrides }).atOnce;
    expect(of({})).toBe(10);
    expect(of({ capacity: 400 })).toBe(20);
    expect(of({ capacity: 50 })).toBe(10);
    expect(of({ capacity: 400, atOnce: 5 })).toBe(5);
  });
});
