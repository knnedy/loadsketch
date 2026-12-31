import { emptied } from "./cache";
import { isAsyncEdge } from "./graph";
import { placesOf } from "./hold";
import type { SimEdge, SimGraph } from "./types";

// The part of a design that decides what happens at one component. Running only
// that part gives the same numbers there, and in a large design far sooner.
// `broken` is what is down for a while.
export function relevantTo(id: string, graph: SimGraph, broken: string[] = []): SimGraph {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const incoming = new Map<string, SimEdge[]>();
  const outgoing = new Map<string, SimEdge[]>();
  const add = (map: Map<string, SimEdge[]>, key: string, edge: SimEdge) => {
    const list = map.get(key);
    if (list) list.push(edge);
    else map.set(key, [edge]);
  };
  for (const edge of graph.edges) {
    add(incoming, edge.target, edge);
    add(outgoing, edge.source, edge);
  }

  // A set goes on to what is added while going through it.
  const matters = new Set([id]);
  // Where a failure or a late answer is noticed, so everything that is waited for
  // matters too.
  const answers = new Set([id]);
  const visit = (each: string) => {
    for (const edge of incoming.get(each) ?? []) matters.add(edge.source);
    const node = nodes.get(each);
    for (const edge of outgoing.get(each) ?? []) {
      // A queue hands over only what its readers have room for, and tries again
      // what they fail.
      if (node?.role === "queue") answers.add(edge.target);
      if (isAsyncEdge(edge, node)) continue;
      // A place is taken until the calls have answered.
      const waits = node !== undefined && Number.isFinite(placesOf(node, 1));
      // An empty cache only fills when it gets answers, and one that is down may let
      // requests go on.
      const fills =
        node !== undefined && broken.includes(each) && (node.passesOn || emptied(node) === 0);
      if (edge.retries > 0 || edge.breakerThreshold > 0 || waits || fills || answers.has(each)) {
        answers.add(edge.target);
      }
    }
  };
  for (let before = -1; before < matters.size + answers.size; ) {
    before = matters.size + answers.size;
    for (const each of matters) visit(each);
    for (const each of answers) {
      matters.add(each);
      visit(each);
    }
  }

  // Where requests are split, the calls to the rest take their share. Those
  // stay, as dead ends.
  const edges = graph.edges.filter(
    ({ source, target }) =>
      matters.has(source) &&
      (matters.has(target) || nodes.get(source)?.fanout === "split"),
  );
  const kept = new Set([...matters, ...edges.map((edge) => edge.target)]);
  return { ...graph, nodes: graph.nodes.filter((node) => kept.has(node.id)), edges };
}
