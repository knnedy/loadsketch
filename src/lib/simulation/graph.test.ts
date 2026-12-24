import { describe, expect, it } from "vitest";
import { orderGraph, type OrderResult } from "./graph";
import {
  resolveGraph,
  type EdgeInput,
  type GraphInput,
  type NodeInput,
} from "./presets";

function node(id: string, preset: NodeInput["preset"] = "compute"): NodeInput {
  return { id, preset };
}

function edge(
  source: string,
  target: string,
  mode: EdgeInput["mode"] = "sync",
): EdgeInput {
  return { id: `${source}-${target}`, source, target, mode };
}

function order(input: GraphInput): OrderResult {
  return orderGraph(resolveGraph(input));
}

function orderOf(input: GraphInput): string[] {
  const result = order(input);
  if (!result.ok) throw new Error(result.error);
  return result.order;
}

describe("refusals", () => {
  it("refuses a diagram with no client", () => {
    const result = order({
      nodes: [node("api"), node("db", "database")],
      edges: [edge("api", "db")],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("client");
  });

  it("refuses an empty diagram", () => {
    const result = order({ nodes: [], edges: [] });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("client");
  });

  it("refuses a loop of synchronous calls and names its members in order", () => {
    const result = order({
      nodes: [node("client", "client"), node("a"), node("b")],
      edges: [edge("client", "a"), edge("a", "b"), edge("b", "a")],
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("cycle");
    expect([["a", "b"], ["b", "a"]]).toContainEqual(result.cycle);
  });

  it("refuses a node that calls itself", () => {
    const result = order({
      nodes: [node("client", "client"), node("a")],
      edges: [edge("client", "a"), edge("a", "a")],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("cycle");
  });

  it("refuses an edge whose source does not exist", () => {
    const result = order({
      nodes: [node("client", "client"), node("a")],
      edges: [edge("client", "a"), edge("ghost", "a")],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("no longer exists");
  });

  it("refuses an edge whose target does not exist", () => {
    const result = order({
      nodes: [node("client", "client"), node("a")],
      edges: [edge("client", "a"), edge("a", "ghost")],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("no longer exists");
  });

  it("reports the missing client before a cycle", () => {
    const result = order({
      nodes: [node("a"), node("b")],
      edges: [edge("a", "b"), edge("b", "a")],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("client");
  });
});

describe("loops", () => {
  it("names only the loop, not what hangs off it", () => {
    const result = order({
      nodes: ["client", "a", "b", "c", "after"].map((id) =>
        node(id, id === "client" ? "client" : "compute"),
      ),
      edges: [
        edge("client", "a"),
        edge("a", "b"),
        edge("b", "c"),
        edge("c", "a"),
        edge("c", "after"),
      ],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const cycle = result.cycle ?? [];
    const start = cycle.indexOf("a");
    expect([...cycle.slice(start), ...cycle.slice(0, start)]).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("allows a loop closed by an async call", () => {
    const result = order({
      nodes: [node("client", "client"), node("a"), node("b")],
      edges: [edge("client", "a"), edge("a", "b"), edge("b", "a", "async")],
    });
    expect(result).toEqual({
      ok: true,
      order: ["client", "a", "b"],
      looped: ["b-a"],
    });
  });

  it("allows a loop through a queue, whose deliveries are always async", () => {
    const result = order({
      nodes: [node("client", "client"), node("worker"), node("q", "queue")],
      edges: [edge("client", "worker"), edge("worker", "q"), edge("q", "worker")],
    });
    expect(result).toMatchObject({ ok: true, looped: ["q-worker"] });
  });

  it("still refuses a synchronous loop next to an async one", () => {
    const result = order({
      nodes: [node("client", "client"), node("a"), node("b")],
      edges: [
        edge("client", "a"),
        edge("a", "b"),
        edge("b", "a"),
        { ...edge("b", "a", "async"), id: "other" },
      ],
    });
    expect(result.ok).toBe(false);
  });

  it("marks nothing as looped when there is no loop", () => {
    const result = order({
      nodes: [node("client", "client"), node("a"), node("b")],
      edges: [edge("client", "a", "async"), edge("a", "b", "async")],
    });
    expect(result).toMatchObject({ ok: true, looped: [] });
  });
});

describe("ordering", () => {
  it("puts every caller before its targets", () => {
    const result = orderOf({
      nodes: [
        node("db", "database"),
        node("api"),
        node("lb", "loadBalancer"),
        node("client", "client"),
      ],
      edges: [edge("client", "lb"), edge("lb", "api"), edge("api", "db")],
    });

    expect(result).toEqual(["client", "lb", "api", "db"]);
  });

  it("orders a diamond with the client first and the join last", () => {
    const result = orderOf({
      nodes: [
        node("client", "client"),
        node("lb", "loadBalancer"),
        node("a"),
        node("b"),
        node("db", "database"),
      ],
      edges: [
        edge("client", "lb"),
        edge("lb", "a"),
        edge("lb", "b"),
        edge("a", "db"),
        edge("b", "db"),
      ],
    });

    expect(result).toEqual(["client", "lb", "a", "b", "db"]);
  });

  it("keeps nodes that no client reaches", () => {
    const result = orderOf({
      nodes: [node("client", "client"), node("api"), node("orphan")],
      edges: [edge("client", "api")],
    });

    expect(result).toHaveLength(3);
    expect(result).toContain("orphan");
  });

  it("returns the same order every time", () => {
    const input: GraphInput = {
      nodes: [
        node("client", "client"),
        node("lb", "loadBalancer"),
        node("a"),
        node("b"),
        node("cache", "cache"),
        node("db", "database"),
      ],
      edges: [
        edge("client", "lb"),
        edge("lb", "a"),
        edge("lb", "b"),
        edge("a", "cache"),
        edge("b", "cache"),
        edge("cache", "db"),
      ],
    };

    expect(orderOf(input)).toEqual(orderOf(input));
  });
});
