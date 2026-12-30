import { describe, expect, it } from "vitest";
import { findingsOf } from "./findings";
import { orderGraph } from "./graph";
import { resolveGraph, type EdgeInput, type GraphInput, type NodeOverrides } from "./presets";
import { recordRun } from "./recording";
import { createState, step } from "./step";
import type { Frame } from "./types";

const SERVERS = ["a", "b", "c"];

function design(
  balancer: NodeOverrides = {},
  { servers = SERVERS, link = {} }: { servers?: string[]; link?: Partial<EdgeInput> } = {},
): GraphInput {
  return {
    nodes: [
      { id: "client", preset: "client", overrides: { rps: 90 } },
      { id: "lb", preset: "loadBalancer", overrides: { noticeS: 10, returnS: 5, ...balancer } },
      ...servers.map((id) => ({ id, preset: "compute" as const, overrides: { capacity: 1000 } })),
    ],
    edges: [
      { id: "in", source: "client", target: "lb", mode: "sync" },
      ...servers.map((id) => ({ id, source: "lb", target: id, mode: "sync" as const, ...link })),
    ],
  };
}

function play(input: GraphInput, ids = ["a"], from = 20, until = 60) {
  const graph = resolveGraph(input);
  const { frames } = recordRun(graph, { kind: "constant" }, ids.map((id) => ({ id, from, until })));
  const answered = (second: number) => {
    const { goodput, generated } = frames[second - 1].totals;
    return goodput / generated;
  };
  const flow = (id: string, second: number) => frames[second - 1].edges[id].flow;
  return { frames, answered, flow };
}

describe("a load balancer that checks its servers", () => {
  it("loses requests until it notices, then the others take over", () => {
    const { answered, flow, frames } = play(design());
    expect(answered(20)).toBeCloseTo(1);
    expect(answered(25)).toBeCloseTo(2 / 3);
    expect(answered(30)).toBeCloseTo(2 / 3);
    expect(answered(32)).toBeCloseTo(1);
    expect(flow("a", 32)).toBe(0);
    expect(flow("b", 32)).toBeCloseTo(45);
    expect(frames[31].edges.a.part).toBe(0);
    expect(frames[31].edges.b.part).toBe(0.5);
    expect(frames[19].edges.b.part).toBeUndefined();
  });

  it("uses a server again a while after it is back", () => {
    const { answered, flow } = play(design());
    expect(flow("a", 64)).toBe(0);
    expect(answered(64)).toBeCloseTo(1);
    expect(flow("a", 67)).toBeCloseTo(30);
  });

  it("loses nothing when it notices at once", () => {
    const { frames } = play(design({ noticeS: 0 }));
    for (const { totals } of frames) expect(totals.goodput).toBeCloseTo(totals.generated);
  });

  it("keeps sending to all when that is what it is set to", () => {
    const { answered, flow } = play(design({ takesOver: false }));
    expect(answered(50)).toBeCloseTo(2 / 3);
    expect(flow("a", 50)).toBeCloseTo(30);
  });

  it("keeps the weights of the servers that are left", () => {
    const input = design();
    input.edges.find(({ id }) => id === "b")!.share = 0.5;
    const { flow } = play(input);
    expect(flow("b", 40)).toBeCloseTo(30);
    expect(flow("c", 40)).toBeCloseTo(60);
  });

  it("sends to all of them when none is left", () => {
    const { answered, flow, frames } = play(design(), SERVERS);
    expect(answered(40)).toBe(0);
    expect(flow("a", 40)).toBeCloseTo(30);
    expect(frames[39].edges.a.part).toBeUndefined();
  });

  it("has nothing to choose with one server", () => {
    const { answered } = play(design({}, { servers: ["a"] }));
    expect(answered(50)).toBe(0);
  });

  it("does nothing for a server that is down shorter than it takes to notice", () => {
    const { frames } = play(design(), ["a"], 20, 28);
    expect(frames.some(({ edges }) => edges.a.part !== undefined)).toBe(false);
  });

  it("can overload the ones that are left", () => {
    const input = design();
    for (const node of input.nodes) if (node.preset === "compute") node.overrides!.capacity = 40;
    const { frames } = play(input);
    expect(frames[19].nodes.b.dropped).toBe(0);
    expect(frames[39].nodes.b.dropped).toBeCloseTo(5);
  });

  it("moves retries along, so no try is lost on the way", () => {
    const graph = resolveGraph(design({ noticeS: 1 }, { link: { retries: 2, backoffMs: 2000 } }));
    const ordered = orderGraph(graph);
    if (!ordered.ok) throw new Error(ordered.error);
    let state = createState();
    const frames: Frame[] = [];
    for (let tick = 1; tick <= 200; tick++) {
      const result = step(graph, ordered.order, state, 1, new Set(tick > 50 ? ["a"] : []));
      state = result.state;
      frames.push(result.frame);
    }
    const sum = (pick: (frame: Frame) => number) =>
      frames.reduce((total, frame) => total + pick(frame) / 10, 0);
    // Ten ticks of a third of the requests failed. Each came back once and worked.
    expect(sum(({ edges }) => edges.b.retry + edges.c.retry)).toBeCloseTo(30);
    expect(sum(({ edges }) => edges.a.retry)).toBe(0);
    expect(state.retries).toEqual({});
  });
});

describe("what the results say about it", () => {
  const names = new Map([["lb", "Balancer"], ["a", "Server A"], ["b", "Server B"], ["c", "Server C"]]);
  const said = (input: GraphInput) =>
    findingsOf(
      recordRun(resolveGraph(input), { kind: "constant" }, [{ id: "a", from: 60, until: 120 }]),
      names,
    );

  it("who noticed, when, and where the requests went", () => {
    expect(said(design()).problem!.why).toBe(
      "You took it down for 1:00. 300 requests reached it and failed. Balancer noticed after 10 seconds and sent the rest to the others.",
    );
    const two = design({}, { servers: ["a", "b"] });
    expect(said(two).problem!.why).toContain("sent the rest to Server B.");
  });

  it("the same as a note when nothing failed", () => {
    const { problem, notes } = said(design({ noticeS: 0 }));
    expect(problem).toBeNull();
    expect(notes.map(({ name, text }) => `${name}: ${text}`)).toContain(
      "Calls to Server A: Went to the others from 1:01 to 2:06",
    );
  });

  it("nothing when nobody takes over", () => {
    expect(said(design({ takesOver: false })).problem!.why).not.toContain("noticed");
  });
});
