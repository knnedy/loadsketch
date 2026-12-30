import { isAsyncEdge } from "./graph";
import type { Frame, SimGraph, SimNode } from "./types";

// A cache that was down comes back empty. Every item has to be fetched once more
// before it can answer, so what is behind it gets the rest. See docs/adr/0002.

// How it comes back: `full` is the part of its items that it has.
export const emptied = (node: SimNode) => (node.items > 0 && node.hitRatio > 0 ? 0 : 1);

export const answering = (node: SimNode, full: number) => node.hitRatio * full;

// The part it has after one tick. Items are asked for equally often, so a request
// for one that is missing brings it back, when whatever is behind it answers.
export function fill(node: SimNode, full: number, served: number, fetched: number) {
  if (full >= 1) return 1;
  const missing = node.hitRatio * (1 - full);
  const next = full + (served * missing * fetched) / node.items;
  // What is left would never quite arrive.
  return next > 0.999 ? 1 : next;
}

// Nearly full is as good as full.
const FULL = 0.95;

// What a cache is doing when it isn't answering as it should.
export function cacheAt(node: SimNode, frame: Frame | undefined) {
  const now = frame?.nodes[node.id];
  if (!now || now.hits === undefined || node.hitRatio === 0) return null;
  if (now.down) return now.unavailable > 0 ? null : "passing";
  if (now.hits >= node.hitRatio * FULL) return null;
  return now.lost ? "partly" : "filling";
}

// A cache whose requests end up here now, because it is down or still empty.
export function missingCache(id: string, { nodes, edges }: SimGraph, frame: Frame) {
  const configs = new Map(nodes.map((node) => [node.id, node]));
  // A set goes on to what is added while going through it.
  const reached = new Set([id]);
  for (const at of reached) {
    for (const edge of edges) {
      if (edge.target !== at || edge.share === 0 || isAsyncEdge(edge, configs.get(edge.source))) continue;
      const doing = cacheAt(configs.get(edge.source)!, frame);
      if (doing) return { id: edge.source, doing } as const;
      reached.add(edge.source);
    }
  }
  return null;
}
