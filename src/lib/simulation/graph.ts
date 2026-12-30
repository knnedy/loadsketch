import type { SimEdge, SimGraph, SimNode } from "./types";

export type OrderResult =
  | { ok: true; order: string[]; looped: string[] }
  | { ok: false; error: string; cycle?: string[] };

// A caller does not wait for an async call, and a queue never waits for its
// consumers, so neither carries a result back.
export function isAsyncEdge(edge: SimEdge, source?: SimNode): boolean {
  return edge.mode === "async" || source?.role === "queue";
}

// Everything the traffic from these can get to, and themselves.
function reachedFrom({ edges }: SimGraph, ids: string[]): Set<string> {
  const reached = new Set(ids);
  // A set goes on to what is added while going through it.
  for (const id of reached) {
    for (const { source, target, share } of edges) if (source === id && share > 0) reached.add(target);
  }
  return reached;
}

// The clients whose traffic gets somewhere. The others have nobody to answer
// them, so what they send doesn't count.
export function sendersIn(graph: SimGraph): SimNode[] {
  const linked = new Set(graph.edges.filter(({ share }) => share > 0).map(({ source }) => source));
  return graph.nodes.filter(({ id, role }) => role === "source" && linked.has(id));
}

// What no traffic can get to, so a run says nothing about it.
export function untestedIn(graph: SimGraph): SimNode[] {
  const reached = reachedFrom(graph, sendersIn(graph).map(({ id }) => id));
  return graph.nodes.filter(({ id, role }) => role !== "source" && !reached.has(id));
}

function sortFrom(graph: SimGraph, edges: SimEdge[]): string[] {
  const indegree = new Map(graph.nodes.map((node) => [node.id, 0]));
  const outgoing = new Map<string, string[]>(
    graph.nodes.map((node) => [node.id, []]),
  );
  for (const edge of edges) {
    outgoing.get(edge.source)?.push(edge.target);
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
  }

  const order = graph.nodes
    .map((node) => node.id)
    .filter((id) => indegree.get(id) === 0);
  for (let head = 0; head < order.length; head++) {
    for (const target of outgoing.get(order[head]) ?? []) {
      const remaining = (indegree.get(target) ?? 0) - 1;
      indegree.set(target, remaining);
      if (remaining === 0) order.push(target);
    }
  }
  return order;
}

// Walks backwards from any unsorted node. Each has an unsorted caller, so the
// walk must meet itself, and that stretch is a loop.
function findCycle(edges: SimEdge[], sorted: string[]): string[] {
  const done = new Set(sorted);
  const callerOf = new Map<string, string>();
  for (const edge of edges) {
    if (!done.has(edge.source) && !done.has(edge.target)) {
      callerOf.set(edge.target, edge.source);
    }
  }
  const path: string[] = [];
  let id = callerOf.keys().next().value;
  while (id !== undefined && !path.includes(id)) {
    path.push(id);
    id = callerOf.get(id);
  }
  return id === undefined ? [] : path.slice(path.indexOf(id)).reverse();
}

// True when `edge` lies on a loop: its source can be reached from its target.
function closesLoop(edge: SimEdge, outgoing: Map<string, string[]>): boolean {
  const seen = new Set([edge.target]);
  for (const id of seen) {
    if (id === edge.source) return true;
    for (const next of outgoing.get(id) ?? []) seen.add(next);
  }
  return false;
}

export function orderGraph(graph: SimGraph): OrderResult {
  if (!graph.nodes.some((node) => node.role === "source")) {
    return {
      ok: false,
      error: "Add a client to generate traffic before running.",
    };
  }

  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const outgoing = new Map<string, string[]>(
    graph.nodes.map((node) => [node.id, []]),
  );
  for (const edge of graph.edges) {
    if (!nodes.has(edge.source) || !nodes.has(edge.target)) {
      return {
        ok: false,
        error: "A connection points to a component that no longer exists.",
      };
    }
    outgoing.get(edge.source)?.push(edge.target);
  }

  const direct = sortFrom(graph, graph.edges);
  if (direct.length === graph.nodes.length) {
    return { ok: true, order: direct, looped: [] };
  }

  // Loops can run when an async call closes them: the engine delivers that
  // call one tick later. What is left must still sort.
  const kept = graph.edges.filter(
    (edge) =>
      !isAsyncEdge(edge, nodes.get(edge.source)) ||
      !closesLoop(edge, outgoing),
  );
  const order = sortFrom(graph, kept);
  if (order.length < graph.nodes.length) {
    return {
      ok: false,
      error: "The diagram has a cycle of synchronous calls.",
      cycle: findCycle(kept, order),
    };
  }

  const position = new Map(order.map((id, index) => [id, index]));
  const looped = graph.edges
    .filter((edge) => isLooped(edge, position))
    .map((edge) => edge.id);
  return { ok: true, order, looped };
}

// An edge that points back in the running order carries work round a loop.
export function isLooped(
  edge: SimEdge,
  position: ReadonlyMap<string, number>,
): boolean {
  return (
    (position.get(edge.target) ?? 0) <= (position.get(edge.source) ?? 0)
  );
}
