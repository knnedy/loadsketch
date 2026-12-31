import { describe, expect, it } from "vitest";
import { lastingIn } from "./lasting";
import { withRetries } from "./outcome";
import { resolveEdge, resolveGraph, type EdgeInput, type NodeOverrides } from "./presets";
import { recordRun } from "./recording";

const STEADY = { kind: "constant" } as const;
const design = (edge: Partial<EdgeInput>, db: NodeOverrides = {}) =>
  resolveGraph({
    nodes: [
      { id: "client", preset: "client", overrides: { rps: 150 } },
      { id: "db", preset: "database", overrides: { capacity: 300, latencyMs: 10, buffer: 1000, ...db } },
    ],
    edges: [{ id: "on", source: "client", target: "db", mode: "sync", retries: 3, ...edge }],
  });
const last = (edge: Partial<EdgeInput>, db?: NodeOverrides) => recordRun(design(edge, db), STEADY).frames.at(-1)!;

describe("a limit on retries", () => {
  it("keeps the extra calls to that part of the new requests", () => {
    const { retry, flow } = last({ retryLimit: 0.1 }, { failRate: 0.5 }).edges.on;
    expect(flow - retry).toBeCloseTo(150, 5);
    expect(retry).toBeCloseTo(15, 1);
    expect(last({}, { failRate: 0.5 }).edges.on.retry).toBeGreaterThan(120);
  });

  it("answers as many more requests as the retries that worked", () => {
    const { totals } = last({ retryLimit: 0.1 }, { failRate: 0.5 });
    expect(totals.goodput).toBeCloseTo((150 + 15) * 0.5, 0);
  });

  it("changes nothing while few enough calls fail", () => {
    const [limited, free] = [last({ retryLimit: 0.2 }, { failRate: 0.05 }), last({}, { failRate: 0.05 })];
    expect(limited.totals.goodput).toBeCloseTo(free.totals.goodput, 6);
    expect(limited.nodes.client.latencyMs).toBeCloseTo(free.nodes.client.latencyMs, 6);
  });

  it("lets a database recover that retries kept overloaded", () => {
    const spike = { kind: "spike", startS: 60, durationS: 60, factor: 3 } as const;
    const after = (edge: Partial<EdgeInput>) => recordRun(design({ timeoutMs: 1000, ...edge }), spike);
    expect(lastingIn(after({}), String)?.id).toBe("db");
    const limited = after({ retryLimit: 0.1 });
    expect(lastingIn(limited, String)).toBeNull();
    expect(limited.frames.at(-1)!.totals.goodput).toBeCloseTo(150, 5);
  });

  it("ends some failures early, in the response times too", () => {
    const zero = { mean: 0, variance: 0 };
    const attempt = { ok: 0.5, good: { mean: 10, variance: 0 }, bad: zero };
    const some = withRetries(attempt, [100, 200], 0.5);
    expect(some.ok).toBeCloseTo(0.5 + 0.25 * 0.5 + 0.0625 * 0.5);
    expect(some.bad.mean).toBeCloseTo((0.0625 * 100 + 0.03125 * 300) / 0.34375);
    expect(withRetries(attempt, [100, 200], 0).ok).toBeCloseTo(0.5);
    expect(withRetries(attempt, [100, 200]).ok).toBeCloseTo(0.875);
  });

  it("is off unless it is set, and never more than everything", () => {
    const of = (retryLimit?: number) => resolveEdge({ id: "e", source: "a", target: "b", mode: "sync", retryLimit }).retryLimit;
    expect([of(), of(0.1), of(-1), of(9), of(NaN)]).toEqual([0, 0.1, 0, 1, 0]);
  });
});
