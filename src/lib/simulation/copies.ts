import type { Fleet, Loss, NodeFrame, SimEdge, SimGraph, SimNode } from "./types";
import { isAsyncEdge, orderGraph } from "./graph";

// What copies really add, and what happens when some of them are down. See docs/adr/0002.
export const COPIES = {
  oneWriter: false,
  reading: 0.95,
  partitions: 0,
  useful: Infinity,
};

// How many single copies they are worth together. Every copy of a database has to
// do each write, so only the reading is shared. A worker needs a partition.
export function worthOf(up: number, { oneWriter, useful }: SimNode, reading: number) {
  const copies = Math.min(up, useful);
  return oneWriter && copies > 1 ? copies / (copies * (1 - reading) + reading) : copies;
}

export const idleCopies = ({ instances, useful }: SimNode, now?: NodeFrame) =>
  now?.down ? 0 : Math.max(0, (now?.copies ?? instances) - useful);

// The part of the requests that only read, after a cache answered some of those.
export const readingAfter = (reading: number, hits: number) =>
  hits < 1 ? Math.max(0, (reading - hits) / (1 - hits)) : 0;

export const sharesReads = ({ oneWriter, instances }: SimNode) => oneWriter && instances > 1;

// What usually reaches each component, before anything is full. What is handed off
// or comes out of a queue is there to be stored, so it counts as writing.
export const usualReading = (graph: SimGraph) =>
  graph.nodes.some(sharesReads) ? readingIn(graph) : new Map(graph.nodes.map((node) => [node.id, node.reading]));

export function readingIn(graph: SimGraph): Map<string, number> {
  const reading = new Map(graph.nodes.map((node) => [node.id, node.reading]));
  const ordered = orderGraph(graph);
  if (!ordered.ok) return reading;
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const outgoing = new Map<string, SimEdge[]>(graph.nodes.map(({ id }) => [id, []]));
  for (const edge of graph.edges) outgoing.get(edge.source)?.push(edge);
  const arriving = new Map<string, { all: number; reads: number }>();
  for (const id of ordered.order) {
    const node = nodes.get(id)!;
    const got = arriving.get(id);
    if (got && got.all > 0) reading.set(id, got.reads / got.all);
    const sent = (node.role === "source" ? node.rps : (got?.all ?? 0)) * (1 - node.hitRatio);
    const edges = outgoing.get(id)!;
    const weight = node.fanout === "split" ? edges.reduce((sum, { share }) => sum + share, 0) : 1;
    for (const edge of edges) {
      const flow = weight > 0 ? (sent * edge.share) / weight : 0;
      const at = arriving.get(edge.target) ?? { all: 0, reads: 0 };
      const part = isAsyncEdge(edge, node) ? 0 : readingAfter(reading.get(id)!, node.hitRatio);
      arriving.set(edge.target, { all: at.all + flow, reads: at.reads + flow * part });
    }
  }
  return reading;
}

// One tick of losing copies. Callers leave out a copy that is down once they have
// noticed, and use it again a while after it is back.
export function lose(
  before: Loss | undefined,
  gone: number,
  { noticeS, returnS }: Pick<SimNode, "noticeS" | "returnS">,
  tickS: number,
): Loss | undefined {
  const { left, ticks } = before ?? { left: 0, ticks: 0 };
  if (gone === left) return gone > 0 ? { gone, left, ticks: 0 } : undefined;
  const seconds = gone > left ? noticeS : returnS;
  if (ticks < Math.round(seconds / tickS)) return { gone, left, ticks: ticks + 1 };
  return gone > 0 ? { gone, left: gone, ticks: 0 } : undefined;
}

// The part of the requests that goes to a copy that isn't there. A database loses a
// copy that only reads.
export function missedPart({ gone, left }: Loss, copies: number, { oneWriter }: SimNode, reading: number) {
  const missed = Math.max(0, gone - left) / (copies - left);
  return oneWriter ? missed * reading : missed;
}

// A load balancer in front finds out in its own time.
export function noticingOf(node: SimNode, callers: SimNode[]) {
  const checking = callers.filter(({ takesOver }) => takesOver);
  if (checking.length === 0) return node;
  return {
    noticeS: Math.max(...checking.map(({ noticeS }) => noticeS)),
    returnS: Math.max(...checking.map(({ returnS }) => returnS)),
  };
}

// Copies that went down leave the ones an autoscaler counts, so it starts others.
export const without = (fleet: Fleet, gone: number): Fleet => ({ ...fleet, ready: fleet.ready - gone });

// How to say what a component has left, when some of its copies are down.
export const partLeft = (now: NodeFrame | undefined) =>
  now?.lost ? { up: now.copies ?? 0, all: (now.copies ?? 0) + now.lost } : null;

// Each partition is read by one copy, so more copies than that get nothing from it.
export const readersOf = (queue: SimNode | undefined) => queue?.partitions || Infinity;

const readsFrom = (id: string, { nodes, edges }: SimGraph) => {
  const configs = new Map(nodes.map((node) => [node.id, node]));
  return edges
    .filter(({ target, share }: SimEdge) => target === id && share > 0)
    .map(({ source }) => configs.get(source));
};

// The most copies of a component that can get work, when queues are all it gets it from.
export const mostUseful = (id: string, graph: SimGraph) =>
  readsFrom(id, graph).reduce((sum, from) => sum + (from?.role === "queue" ? readersOf(from) : Infinity), 0) ||
  Infinity;

// The queues that need more partitions before that many copies all get work.
export const tooFewPartitions = (id: string, graph: SimGraph, copies: number) =>
  copies <= mostUseful(id, graph)
    ? []
    : readsFrom(id, graph).filter((from): from is SimNode => !!from && readersOf(from) < copies);
