import { describe, expect, it } from "vitest";
import { changesBetween } from "./changes";
import { findingsOf } from "./findings";
import { resolveGraph, type NodeOverrides } from "./presets";
import { limitOf, recordRun } from "./recording";
import type { Outage } from "./run-settings";

const STEADY = { kind: "constant" } as const;
const names = new Map([["client", "Visitors"], ["api", "API"], ["db", "Orders"]]);
const slow = (id: string, times = 5): Outage => ({ id, from: 60, until: 120, slow: times });

const design = (rps: number, db: NodeOverrides = {}, api: NodeOverrides = {}) =>
  resolveGraph({
    nodes: [
      { id: "client", preset: "client", overrides: { rps } },
      { id: "api", preset: "compute", overrides: { capacity: 2000, latencyMs: 10, buffer: 100, ...api } },
      { id: "db", preset: "database", overrides: { capacity: 500, latencyMs: 10, buffer: 100, ...db } },
    ],
    edges: [
      { id: "in", source: "client", target: "api", mode: "sync" },
      { id: "on", source: "api", target: "db", mode: "sync" },
    ],
  });

describe("something gets slower", () => {
  it("takes longer for each request and finishes fewer, only for that time", () => {
    const { frames, graph } = recordRun(design(80), STEADY, [slow("db")]);
    const at = (second: number) => frames[second - 1].nodes.db;
    const config = graph.nodes.find(({ id }) => id === "db")!;
    expect([at(60).slow, at(61).slow, at(120).slow, at(121).slow]).toEqual([undefined, 5, 5, undefined]);
    expect(at(90).utilization / at(50).utilization).toBeCloseTo(5, 1);
    expect([limitOf(config, at(50)), limitOf(config, at(90))]).toEqual([500, 100]);
    expect(at(90).latencyMs).toBeGreaterThan(at(50).latencyMs * 5);
    expect(at(200).latencyMs).toBeCloseTo(at(50).latencyMs, 3);
  });

  it("multiplies with copies, and leaves one without a limit without one", () => {
    const { frames, graph } = recordRun(design(80, {}, { instances: 2 }), STEADY, [slow("api")]);
    expect(limitOf(graph.nodes[1], frames[89].nodes.api)).toBe(800);
    const service = { ...design(80) };
    service.nodes = service.nodes.map((node) => (node.id === "db" ? { ...node, capacity: Infinity, power: Infinity, atOnce: 0 } : node));
    const { frames: free } = recordRun(service, STEADY, [slow("db")]);
    expect(free[89].nodes.db.limit).toBeUndefined();
    expect(free[89].nodes.db.latencyMs).toBeCloseTo(50, 0);
  });

  it("is named as the cause, with the way back as the fix", () => {
    const { problem } = findingsOf(recordRun(design(200), STEADY, [slow("db")]), names);
    expect(problem).toMatchObject({ id: "db", cause: "full", fix: { kind: "revive", id: "db" } });
    expect(problem!.why).toMatch(/^You made it 5 times slower\. It gets up to 200\/s but can handle 100\/s\..* filled up in [12] seconds?\.$/);
  });

  it("is named when its caller breaks first", () => {
    const { problem } = findingsOf(recordRun(design(80, {}, { atOnce: 3, buffer: 0 }), STEADY, [slow("db")]), names);
    expect(problem).toMatchObject({ id: "api", fix: { kind: "revive", id: "db" } });
    expect(problem!.why).toMatch(/^You made Orders 5 times slower\. /);
  });

  it("isn't blamed for what broke before it", () => {
    const { problem } = findingsOf(recordRun(design(600), STEADY, [slow("db")]), names);
    expect(problem!.why).not.toContain("slower");
    expect(problem!.fix!.kind).toBe("grow");
  });

  it("says how much longer answers took, or that nobody noticed", () => {
    const { problem, calm } = findingsOf(recordRun(design(80), STEADY, [slow("db", 3)]), names);
    expect(problem).toBeNull();
    expect(calm.title).toBe("Nothing is lost while Orders is 3 times slower");
    expect(calm.why).toMatch(/^The slowest 1% of answers took \d+ms, instead of \d+ms\.$/);
    const quick = findingsOf(recordRun(design(80, { latencyMs: 0.1 }), STEADY, [slow("db", 2)]), names);
    expect(quick.calm.why).toBe("Answers took about as long as before.");
  });

  it("is told as a change", () => {
    const graph = design(80);
    const tested = (outages: Outage[]) => ({ graph, names, load: STEADY, outages });
    const text = (a: Outage[], b: Outage[]) => changesBetween(tested(a), tested(b)).map((change) => change.text);
    expect(text([], [slow("db")])).toEqual(["5 times slower 1:00 to 2:00"]);
    expect(text([slow("db")], [])).toEqual(["at full speed again"]);
    expect(text([{ id: "db", from: 60, until: 120 }], [slow("db")])).toEqual(["down 1:00 to 2:00 → 5 times slower 1:00 to 2:00"]);
  });
});
