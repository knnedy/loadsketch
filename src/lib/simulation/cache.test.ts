import { describe, expect, it } from "vitest";
import { findingsOf } from "./findings";
import { resolveGraph, type GraphInput, type NodeOverrides } from "./presets";
import { findSize, recordRun } from "./recording";
import { relevantTo } from "./relevant";
import type { NodeFrame } from "./types";

const design = (cache: NodeOverrides = {}, db: NodeOverrides = {}, behind = true): GraphInput => ({
  nodes: [
    { id: "client", preset: "client", overrides: { rps: 100 } },
    { id: "api", preset: "compute", overrides: { capacity: 1000 } },
    { id: "cache", preset: "cache", overrides: { hitRatio: 0.8, items: 1000, ...cache } },
    { id: "db", preset: "database", overrides: { capacity: 1000, ...db } },
  ],
  edges: [
    { id: "in", source: "client", target: "api", mode: "sync" },
    { id: "look", source: "api", target: "cache", mode: "sync" },
    ...(behind ? [{ id: "miss", source: "cache", target: "db", mode: "sync" as const }] : []),
  ],
});

const outages = [{ id: "cache", from: 60, until: 120 }];

function play(input: GraphInput) {
  const { frames, summary } = recordRun(resolveGraph(input), { kind: "constant" }, outages);
  const at = (second: number, id: string): NodeFrame => frames[second - 1].nodes[id];
  const answered = (second: number) => frames[second - 1].totals.goodput / 100;
  return { frames, summary: summary!, at, answered };
}

describe("a cache that goes down", () => {
  it("lets its requests go on to the database", () => {
    const { at, answered } = play(design());
    expect(at(60, "db").offered).toBeCloseTo(20);
    expect(at(90, "db").offered).toBeCloseTo(100);
    expect(at(90, "cache")).toMatchObject({ down: true, hits: 0, dropped: 0, unavailable: 0 });
    expect(answered(90)).toBeCloseTo(1);
  });

  it("fails them when it is set to, or when there is nothing behind it", () => {
    for (const input of [design({ passesOn: false }), design({}, {}, false)]) {
      const { at, answered } = play(input);
      expect(answered(90)).toBe(0);
      expect(at(90, "cache").unavailable).toBeCloseTo(100);
    }
  });

  it("comes back empty and fills with what it is asked for", () => {
    const { at } = play(design());
    // One time constant is 1,000 items at 80 requests a second: 12.5 seconds.
    expect(at(121, "cache").hits).toBeLessThan(0.1);
    expect(at(133, "cache").hits! / 0.8).toBeCloseTo(1 - Math.exp(-1), 1);
    expect(at(133, "db").offered).toBeGreaterThan(at(170, "db").offered);
    expect(at(280, "cache").hits).toBeUndefined();
    expect(at(280, "db").offered).toBeCloseTo(20);
  });

  it("can come back with everything it had", () => {
    const { at } = play(design({ items: 0 }));
    expect(at(121, "cache").hits).toBeUndefined();
    expect(at(121, "db").offered).toBeCloseTo(20);
  });

  it("doesn't fill while the database behind it fails", () => {
    const works = play(design());
    const fails = play(design({}, { failRate: 0.9 }));
    expect(fails.at(140, "cache").hits!).toBeLessThan(works.at(140, "cache").hits! / 3);
  });

  it("starts the run with everything in it", () => {
    const { at } = play(design());
    expect(at(1, "cache").hits).toBeUndefined();
  });

  it("needs what is behind it once it has to fill again", () => {
    const input = design();
    input.nodes.push({ id: "files", preset: "database" });
    input.edges.push({ id: "read", source: "cache", target: "files", mode: "sync" });
    const ids = (broken?: string[]) =>
      relevantTo("db", resolveGraph(input), broken).nodes.map(({ id }) => id);
    expect(ids()).not.toContain("files");
    expect(ids(["cache"])).toContain("files");
  });

  it("the right size for the database is enough without the cache", () => {
    const graph = resolveGraph(design({}, { capacity: 40, buffer: 10 }));
    expect(findSize("capacity", "db", graph, { kind: "constant" }, outages)).toBeGreaterThanOrEqual(100);
    expect(findSize("capacity", "db", graph, { kind: "constant" })).toBeLessThan(100);
  });
});

describe("what the results say about it", () => {
  const names = new Map([["api", "API"], ["cache", "Redis"], ["db", "PostgreSQL"]]);
  const said = (input: GraphInput) =>
    findingsOf(recordRun(resolveGraph(input), { kind: "constant" }, outages), names);

  it("names the cache when the database breaks without it", () => {
    const { problem } = said(design({}, { capacity: 50 }));
    expect(problem!.title).toMatch(/^PostgreSQL runs out of room at 1:0/);
    expect(problem!.why).toMatch(/^Redis is down, so its requests come here too\. It gets up to 100\/s/);
  });

  it("says when it never filled again", () => {
    const { notes } = said(design({ items: 100_000 }, { capacity: 1000 }));
    expect(notes.map(({ name, text }) => `${name}: ${text}`)).toContain("Redis: Down for 1:00, and still filling at the end");
  });

  it("says when it was full again", () => {
    const { problem, notes } = said(design());
    expect(problem).toBeNull();
    expect(notes.find(({ name }) => name === "Redis")!.text).toMatch(/^Down for 1:00, full again at 2:\d\d$/);
  });
});
