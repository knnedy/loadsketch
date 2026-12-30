import { describe, expect, it } from "vitest";
import { findingsOf } from "./findings";
import type { LoadProfile } from "./load-profile";
import { resolveGraph, type EdgeInput } from "./presets";
import { findSize, recordRun } from "./recording";

const STEADY: LoadProfile = { kind: "constant" };
const names = new Map([["client", "Visitors"], ["api", "API"], ["db", "Orders"]]);

function design(api: Record<string, number>, db: Record<string, number>, link: Partial<EdgeInput> = {}) {
  return resolveGraph({
    nodes: [
      { id: "client", preset: "client", overrides: { rps: 100 } },
      { id: "api", preset: "compute", overrides: { capacity: 1000, latencyMs: 20, buffer: 100, ...api } },
      { id: "db", preset: "database", overrides: { capacity: 5000, buffer: 1000, ...db } },
    ],
    edges: [
      { id: "in", source: "client", target: "api", mode: "sync" },
      { id: "call", source: "api", target: "db", mode: "sync", ...link },
    ],
  });
}

const play = (...args: Parameters<typeof design>) => {
  const run = recordRun(design(...args), STEADY);
  return { run, ...findingsOf(run, names) };
};

describe("a server that waits for something slow", () => {
  const slow = [{ atOnce: 100 }, { latencyMs: 2000 }] as const;

  it("fills up although it could do more, and says what it waits for", () => {
    const { run, problem } = play(...slow);
    const { api } = run.frames[200].nodes;
    expect(api.held).toBeCloseTo(100, 6);
    expect(api.served).toBeCloseTo(100 / 2.02, 0);
    expect(problem).toMatchObject({ id: "api", cause: "full", fix: { kind: "grow", id: "api" } });
    expect(problem!.why).toBe(
      "Waiting for Orders takes up all 100 requests it can hold at once. Orders takes 2.0s to answer.",
    );
  });

  it("waits as long for a busy database, however many it can hold", () => {
    const meanWith = (atOnce: number) => play({ atOnce }, { capacity: 120, latencyMs: 20 }).run.frames[200].nodes.client.latencyMs;
    expect(meanWith(0)).toBeGreaterThan(60);
    expect(meanWith(400)).toBeCloseTo(meanWith(0), 6);
  });

  it("needs enough copies to hold them all", () => {
    const copies = findSize("instances", "api", design(...slow), STEADY)!;
    expect(copies).toBeGreaterThanOrEqual(3);
    expect(play({ ...slow[0], instances: copies }, slow[1]).lost).toBeLessThan(1);
  });

  it("is not in trouble when it does not wait", () => {
    expect(play({ atOnce: 100 }, { latencyMs: 5 }).problem).toBeNull();
  });
});

describe("a caller that gives up", () => {
  it("says who gave up on whom, and that the work was still done", () => {
    const { run, problem, answered } = play({}, { latencyMs: 300 }, { timeoutMs: 500 });
    expect(answered).toBeCloseTo(1 - Math.exp(-500 / 300), 1);
    expect(run.frames[100].nodes.db.served).toBeCloseTo(100, 6);
    expect(problem).toMatchObject({ id: "db", cause: "late", fix: null });
    expect(problem!.title).toMatch(/^API gives up on Orders at 0:0\d$/);
    expect(problem!.why).toMatch(/^It waits 500ms at most, and [\d.]+K answers came later than that\./);
  });

  it("offers more room when the wait comes from a full line, and that helps", () => {
    const db = { capacity: 90, latencyMs: 50 };
    const { problem } = play({}, db, { timeoutMs: 1000 });
    expect(problem).toMatchObject({ cause: "late", fix: { kind: "grow", id: "db" } });
    const capacity = findSize("capacity", "db", design({}, db, { timeoutMs: 1000 }), STEADY)!;
    expect(play({}, { ...db, capacity }, { timeoutMs: 1000 }).lost).toBeLessThan(1);
  });

  it("says so when trying again saved every request", () => {
    const { problem, lost } = play({}, { latencyMs: 100 }, { timeoutMs: 900, retries: 3 });
    expect(lost).toBeLessThan(1);
    expect(problem === null || problem.covered).toBe(true);
  });
});
