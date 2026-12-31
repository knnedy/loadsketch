import { describe, expect, it } from "vitest";
import { follow, partsOf, type Followed } from "./again";
import { orderGraph } from "./graph";
import { resolveGraph, type EdgeInput, type GraphInput, type NodeOverrides } from "./presets";
import { createState, step } from "./step";

type Part = [id: string, overrides: NodeOverrides];
type Link = [source: string, target: string, extra?: Partial<EdgeInput>];

// Everything is instant and has plenty of room, so only what is asked for matters.
const design = (parts: Part[], links: Link[]): GraphInput => ({
  nodes: [
    { id: "client", preset: "client", overrides: { rps: 100 } },
    ...parts.map(([id, overrides]) => ({
      id,
      preset: "compute" as const,
      overrides: { capacity: 100_000, latencyMs: 0, atOnce: 0, ...overrides },
    })),
  ],
  edges: links.map(([source, target, extra]) => ({ id: `${source}-${target}`, source, target, mode: "sync", ...extra })),
});

function settled(input: GraphInput) {
  const graph = resolveGraph(input);
  const ordered = orderGraph(graph);
  if (!ordered.ok) throw new Error(ordered.error);
  let result = step(graph, ordered.order, createState(), 1);
  for (let i = 0; i < 300; i++) result = step(graph, ordered.order, result.state, 1);
  const { nodes, totals } = result.frame;
  return { answered: totals.goodput, retries: totals.retries, offered: (id: string) => nodes[id].offered };
}

const cache: Part = ["cache", { hitRatio: 0.8 }];
const dead: Part = ["db", { failRate: 1 }];

describe("a request that missed the cache misses it again", () => {
  it("retries don't help what only a broken database has", () => {
    const run = settled(design([cache, dead], [["client", "cache", { retries: 3 }], ["cache", "db"]]));
    expect(run.answered).toBeCloseTo(80);
    expect(run.offered("cache")).toBeCloseTo(160);
    expect(run.offered("db")).toBeCloseTo(80);
  });

  it("retries help when the database only fails now and then", () => {
    const run = settled(design([cache, ["db", { failRate: 0.5 }]], [["client", "cache", { retries: 1 }], ["cache", "db"]]));
    expect(run.answered).toBeCloseTo(95);
    expect(run.retries).toBeCloseTo(10);
    expect(run.offered("db")).toBeCloseTo(30);
  });

  it("whoever tries again", () => {
    const links = (at: number): Link[] =>
      (["client-api", "api-cache", "cache-db"] as const).map((link, i) => {
        const [source, target] = link.split("-");
        return [source, target, { retries: at === i || at === 3 ? 2 : 0 }];
      });
    for (const at of [0, 1, 2, 3]) {
      expect(settled(design([["api", {}], cache, dead], links(at))).answered, `${at}`).toBeCloseTo(80);
    }
  });

  it("in both of two caches", () => {
    const run = settled(
      design([["cdn", { hitRatio: 0.5 }], cache, dead], [["client", "cdn", { retries: 3 }], ["cdn", "cache"], ["cache", "db"]]),
    );
    expect(run.answered).toBeCloseTo(90);
    expect(run.offered("db")).toBeCloseTo(40);
  });

  it("on whichever server the load balancer picks", () => {
    const run = settled(
      design(
        [["lb", { fanout: "split" }], ["a", {}], ["b", {}], cache, dead],
        [
          ["client", "lb", { retries: 3 }],
          ["lb", "a", { share: 0.5 }],
          ["lb", "b", { share: 0.5 }],
          ["a", "cache"],
          ["b", "cache"],
          ["cache", "db"],
        ],
      ),
    );
    expect(run.answered).toBeCloseTo(80);
    expect(run.offered("db")).toBeCloseTo(80);
  });
});

describe("a request that needs a call needs it again", () => {
  it("and the others don't", () => {
    const run = settled(design([["api", {}], dead], [["client", "api", { retries: 3 }], ["api", "db", { share: 0.4 }]]));
    expect(run.answered).toBeCloseTo(60);
    expect(run.offered("api")).toBeCloseTo(220);
    expect(run.offered("db")).toBeCloseTo(160);
  });

  it("each call by itself", () => {
    const run = settled(
      design(
        [["api", {}], ["a", { failRate: 1 }], ["b", { failRate: 0.5 }]],
        [["client", "api", { retries: 1 }], ["api", "a", { share: 0.2 }], ["api", "b", { share: 0.4 }]],
      ),
    );
    expect(run.answered).toBeCloseTo(100 * 0.8 * (0.6 + 0.4 * 0.75));
  });
});

describe("what is told apart", () => {
  const followed = (input: GraphInput) => {
    const graph = resolveGraph(input);
    const ordered = orderGraph(graph);
    if (!ordered.ok) throw new Error(ordered.error);
    const all = new Map<string, Followed>();
    for (const id of [...ordered.order].reverse()) {
      const found = follow(graph.nodes.find((node) => node.id === id)!, graph.edges.filter(({ source }) => source === id), all);
      if (found) all.set(id, found);
    }
    return all;
  };

  it("is nothing when every request goes the same way", () => {
    expect(followed(design([["api", {}], ["db", {}]], [["client", "api"], ["api", "db"]])).size).toBe(0);
  });

  it("adds up to all requests", () => {
    const api = followed(design([["api", { hitRatio: 0.5 }], ["a", {}], cache, ["db", {}]], [["api", "a", { share: 0.3 }], ["api", "cache"], ["cache", "db"]])).get("api")!;
    expect(api.kinds).toHaveLength(5);
    const parts = partsOf(api, api.facts.map(() => 0.3), undefined);
    expect(parts.reduce((sum, part) => sum + part, 0)).toBeCloseTo(1);
  });

  it("has a limit, and what is past it still counts", () => {
    const ids = Array.from({ length: 8 }, (_, i) => `s${i}`);
    const input = design(
      [["api", {}], ...ids.map((id): Part => [id, { failRate: 1 }])],
      [["client", "api", { retries: 1 }], ...ids.map((id): Link => ["api", id, { share: 0.2 }])],
    );
    expect(followed(input).get("api")!.kinds).toHaveLength(16);
    const { answered } = settled(input);
    expect(answered).toBeGreaterThan(100 * 0.8 ** 8);
    expect(answered).toBeLessThan(100 * 0.8 ** 4);
  });
});
