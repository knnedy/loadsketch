import { describe, expect, it } from "vitest";
import { checkGoal, goalOf } from "./goal";
import { resolveGraph, type GraphInput } from "./presets";
import { recordRun } from "./recording";

const shop = (rps: number, api: object = {}) =>
  resolveGraph({
    nodes: [
      { id: "client", preset: "client", overrides: { rps } },
      { id: "api", preset: "compute", overrides: { capacity: 100, latencyMs: 50, buffer: 100, ...api } },
    ],
    edges: [{ id: "e", source: "client", target: "api", mode: "sync" }],
  } satisfies GraphInput);
const check = (graph: ReturnType<typeof shop>, percent: number, ms: number) =>
  checkGoal(recordRun(graph, { kind: "constant" }).frames, graph, { percent, ms });

describe("goalOf", () => {
  it("keeps a goal, in tenths of a percent and whole milliseconds", () => {
    expect(goalOf({ percent: 99, ms: 300 })).toEqual({ percent: 99, ms: 300 });
    expect(goalOf({ percent: 99.54, ms: 300.4, html: "<b>" })).toEqual({ percent: 99.5, ms: 300 });
  });

  it.each([
    null, undefined, "x", 5, [], {}, { percent: 99 }, { ms: 300 },
    { percent: 100, ms: 300 }, { percent: 79, ms: 300 }, { percent: "99", ms: 300 },
    { percent: 99, ms: 0 }, { percent: 99, ms: 1e9 }, { percent: NaN, ms: 300 }, { percent: 99, ms: Infinity },
  ])("is nothing for %j", (raw) => {
    expect(goalOf(raw)).toBeNull();
  });
});

describe("checkGoal", () => {
  it("is met with room to spare, missed by far, and close in between", () => {
    const calm = shop(20);
    expect(check(calm, 99, 1000)!.verdict).toBe("met");
    expect(check(calm, 99, 20)!.verdict).toBe("missed");
    // An answer that takes 50 ms on average takes 230 ms once in a hundred times.
    expect(check(calm, 99, 230)!.verdict).toBe("close");
  });

  it("counts a lost request against it, however long people wait", () => {
    const result = check(shop(200), 80, 60_000)!;
    expect(result.verdict).toBe("missed");
    expect(result.lost).toBeCloseTo(0.5, 1);
    expect(result.inTime + result.late + result.lost).toBeCloseTo(1);
  });

  it("isn't sure of the last few when something is nearly full", () => {
    expect(check(shop(95, { buffer: 20 }), 99.9, 10_000)!.verdict).toBe("close");
    expect(check(shop(50, { buffer: 20 }), 99.9, 10_000)!.verdict).toBe("met");
  });

  it("doesn't wait for what a queue hands on", () => {
    const later = (rps: number) =>
      resolveGraph({
        nodes: [
          { id: "client", preset: "client", overrides: { rps } },
          { id: "queue", preset: "queue", overrides: {} },
          { id: "worker", preset: "compute", overrides: { capacity: 10, latencyMs: 5000 } },
        ],
        edges: [
          { id: "a", source: "client", target: "queue", mode: "async" },
          { id: "b", source: "queue", target: "worker", mode: "async" },
        ],
      });
    expect(check(later(50), 99.9, 300)!.verdict).toBe("met");
  });

  it("has nothing to say when nothing is sent", () => {
    const graph = shop(20);
    expect(checkGoal([], graph, { percent: 99, ms: 300 })).toBeNull();
    expect(check(shop(0), 99, 300)).toBeNull();
  });
});
