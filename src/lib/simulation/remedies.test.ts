import { describe, expect, it } from "vitest";
import { buildTemplate, templates } from "@/lib/catalog/templates";
import { findingsOf } from "./findings";
import { fromTopology } from "./from-topology";
import type { LoadProfile } from "./load-profile";
import { resolveGraph, type EdgeInput, type NodeInput } from "./presets";
import { finish, recordRun } from "./recording";
import { MOST_READERS, searchRemedies, withCache, type Remedy } from "./remedies";
import type { SimGraph } from "./types";

const STEADY: LoadProfile = { kind: "constant" };
const SPIKE: LoadProfile = { kind: "spike", startS: 60, durationS: 60, factor: 3 };

const of = <K extends Remedy["kind"]>(remedies: Remedy[], kind: K) =>
  remedies.find((each) => each.kind === kind) as Extract<Remedy, { kind: K }>;

const change = (graph: SimGraph, id: string, patch: Partial<SimGraph["nodes"][number]>): SimGraph => ({
  ...graph,
  nodes: graph.nodes.map((node) => (node.id === id ? { ...node, ...patch } : node)),
});

function applied(graph: SimGraph, id: string, remedy: Remedy): SimGraph | null {
  if (remedy.kind === "machine") return remedy.size && change(graph, id, { [remedy.key]: remedy.size }) || null;
  if (remedy.kind === "copies") return remedy.count ? change(graph, id, { instances: remedy.count }) : null;
  if (remedy.kind === "limit" || remedy.kind === "stop" || !remedy.hits) return null;
  return remedy.kind === "caching"
    ? change(graph, remedy.cache, { hitRatio: remedy.hits })
    : withCache(graph, id, remedy.hits);
}

const db = (overrides: NodeInput["overrides"]): NodeInput => ({
  id: "db",
  preset: "database",
  defaults: { oneWriter: true },
  overrides: { capacity: 100, ...overrides },
});
const link = (source: string, target: string, more: Partial<EdgeInput> = {}): EdgeInput => ({ id: `${source}-${target}`, source, target, mode: "sync", ...more });

const shop = (reading: number, rps = 300, more: Partial<EdgeInput> = {}) =>
  resolveGraph({
    nodes: [
      { id: "client", preset: "client", overrides: { rps, reading } },
      { id: "api", preset: "compute", overrides: { capacity: 5000 } },
      db({}),
    ],
    edges: [link("client", "api"), link("api", "db", more)],
  });
const ask = (graph: SimGraph, copies = true) =>
  finish(searchRemedies({ id: "db", keys: ["capacity"], copies }, graph, STEADY));

describe("what can be done about a full database", () => {
  it.each(templates.map((item) => item.id))("each one is enough by itself: %s", (id) => {
    let next = 0;
    const { nodes, edges } = buildTemplate(templates.find((item) => item.id === id)!, () => ++next, { x: 0, y: 0 });
    const graph = resolveGraph(fromTopology(nodes, edges));
    const { problem } = findingsOf(recordRun(graph, SPIKE), new Map());
    const target = problem?.fix?.id;
    if (nodes.find((node) => node.id === target)?.data.category !== "database") return;
    const remedies = finish(searchRemedies({ id: target!, watch: problem!.id, keys: ["capacity"], copies: true }, graph, SPIKE));
    expect(remedies.map(({ kind }) => kind)).toEqual(["machine", expect.stringMatching(/^cach/), "copies"]);
    for (const remedy of remedies) {
      const better = applied(graph, target!, remedy);
      if (!better) continue;
      const after = findingsOf(recordRun(better, SPIKE), new Map()).problem;
      expect([remedy.kind, after?.id]).not.toEqual([remedy.kind, problem!.id]);
    }
  });

  it("read copies and a cache do for reading", () => {
    const remedies = ask(shop(0.95));
    expect(of(remedies, "copies").count).toBe(6);
    expect(of(remedies, "copies").writes).toBeCloseTo(0.05);
    expect(of(remedies, "cache")).toMatchObject({ hits: 0.8, links: ["api-db"] });
  });

  it("only a bigger machine does for writing", () => {
    const remedies = ask(shop(0.1));
    expect(of(remedies, "machine").size).toBeGreaterThanOrEqual(300);
    expect(of(remedies, "copies")).toMatchObject({ count: null });
    expect(of(remedies, "cache")).toMatchObject({ hits: null, most: 0.09 });
  });

  it("never needs more read copies than there can be", () => {
    // Without the limit it would take 23.
    const { count } = of(ask(shop(0.72, 340)), "copies");
    expect(count === null || count <= MOST_READERS + 1).toBe(true);
    expect(of(ask(shop(1, 1590)), "copies").count).toBe(MOST_READERS + 1);
    expect(of(ask(shop(1, 1700)), "copies").count).toBeNull();
  });

  it("the cache that is there answers more, but never what writes", () => {
    const cached = (reading: number) =>
      resolveGraph({
        nodes: [
          { id: "client", preset: "client", overrides: { rps: 300, reading } },
          { id: "cache", preset: "cache", overrides: { hitRatio: 0.5 } },
          db({}),
        ],
        edges: [link("client", "cache"), link("cache", "db")],
      });
    const { cache, hits } = of(ask(cached(0.95)), "caching");
    expect(cache).toBe("cache");
    expect(hits).toBeGreaterThan(0.7);
    expect(hits).toBeLessThan(0.8);
    expect(of(ask(cached(0.6)), "caching")).toMatchObject({ hits: null, most: 0.59 });
  });

  it("callers that give up are helped too", () => {
    const graph = shop(0.95, 300, { timeoutMs: 500 });
    for (const remedy of ask(graph)) {
      const after = recordRun(applied(graph, "db", remedy)!, STEADY).summary!;
      expect(after.successRate).toBeGreaterThan(0.99);
    }
  });

  it("jobs from a queue are there to be stored, so a cache is no use", () => {
    const graph = resolveGraph({
      nodes: [
        { id: "client", preset: "client", overrides: { rps: 300 } },
        { id: "queue", preset: "queue" },
        db({}),
      ],
      edges: [link("client", "queue"), link("queue", "db")],
    });
    const remedies = finish(searchRemedies({ id: "db", watch: "queue", keys: ["capacity"], copies: false }, graph, STEADY));
    expect(remedies.map(({ kind }) => kind)).toEqual(["machine", "cache"]);
    expect(of(remedies, "cache")).toMatchObject({ hits: null, most: 0 });
    expect(of(remedies, "machine").size).toBeGreaterThan(300);
  });
});
