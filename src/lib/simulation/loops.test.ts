import { describe, expect, it } from "vitest";
import { orderGraph } from "./graph";
import { resolveGraph, type EdgeInput, type NodeInput } from "./presets";
import { createState, step } from "./step";
import type { Frame } from "./types";

function run(nodes: NodeInput[], edges: EdgeInput[], ticks: number): Frame[] {
  const graph = resolveGraph({ nodes, edges });
  const ordered = orderGraph(graph);
  if (!ordered.ok) throw new Error(ordered.error);
  let state = createState();
  return Array.from({ length: ticks }, () => {
    const result = step(graph, ordered.order, state, 1);
    state = result.state;
    return result.frame;
  });
}

const client: NodeInput = {
  id: "client",
  preset: "client",
  overrides: { rps: 100 },
};
const service = (id: string, capacity: number): NodeInput => ({
  id,
  preset: "compute",
  overrides: { capacity, buffer: 0 },
});
const link = (
  source: string,
  target: string,
  extra: Partial<EdgeInput> = {},
): EdgeInput => ({
  id: `${source}-${target}`,
  source,
  target,
  mode: "sync",
  ...extra,
});

describe("work that goes round a loop", () => {
  const half = [
    link("client", "a"),
    link("a", "b"),
    link("b", "a", { mode: "async", share: 0.5 }),
  ];

  it("comes back one tick later", () => {
    const frames = run(
      [client, service("a", 10_000), service("b", 10_000)],
      half,
      3,
    );
    expect(frames.map((f) => f.nodes.a.offered)).toEqual([
      expect.closeTo(100),
      expect.closeTo(150),
      expect.closeTo(175),
    ]);
  });

  it("settles where arrivals equal the client plus what returns", () => {
    const last = run(
      [client, service("a", 10_000), service("b", 10_000)],
      half,
      200,
    ).at(-1)!;
    expect(last.nodes.a.offered).toBeCloseTo(200);
    expect(last.edges["b-a"].flow).toBeCloseTo(100);
    expect(last.totals.generated).toBeCloseTo(100);
  });

  it("overloads a component when everything comes back", () => {
    const last = run(
      [client, service("a", 300), service("b", 10_000)],
      [link("client", "a"), link("a", "b"), link("b", "a", { mode: "async" })],
      200,
    ).at(-1)!;
    expect(last.nodes.a.served).toBeCloseTo(300);
    expect(last.nodes.a.dropped).toBeCloseTo(100);
  });

  it("stays finite when a loop multiplies without a capacity limit", () => {
    const open = (id: string): NodeInput => ({ id, preset: "external" });
    const back = { mode: "async" } as const;
    const frames = run(
      [client, open("a"), open("b"), open("c")],
      [
        link("client", "a"),
        link("a", "b", back),
        link("a", "c", back),
        link("b", "a", back),
        link("c", "a", back),
      ],
      3000,
    );
    const values = Object.values(frames.at(-1)!.nodes).flatMap((node) =>
      Object.values(node).filter((value) => typeof value === "number"),
    );
    expect(values.every(Number.isFinite)).toBe(true);
  });
});
