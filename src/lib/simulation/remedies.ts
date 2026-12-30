import { readingIn } from "./copies";
import { isAsyncEdge, orderGraph } from "./graph";
import type { LoadProfile } from "./load-profile";
import { resolveEdge, resolveNode } from "./presets";
import { profileFor } from "./profiles";
import { keepsUp, ROOM_TO_SPARE, searchSize, type SizeKey, type Work } from "./recording";
import { relevantTo } from "./relevant";
import type { Outage } from "./run-settings";
import type { SimGraph, SimNode } from "./types";

// What can be done about a full database. Null means that it isn't enough alone.
export type Remedy =
  | { kind: "machine"; key: SizeKey; size: number | null }
  // The part of what it gets that writes decides whether copies help.
  | { kind: "copies"; count: number | null; writes: number }
  // The cache in front of it answers more, or there is a new one.
  | { kind: "caching"; cache: string; was: number; hits: number | null; most: number }
  | { kind: "cache"; hits: number | null; most: number; links: string[] };

export const NEW_CACHE = { componentId: "redis", category: "cache" } as const;
const NEW_ID = "new cache";
// The most Amazon RDS allows beside the one that writes.
export const MOST_READERS = 15;
// Some things are always asked for the first time.
const FOUND_AT_MOST = 0.99;

const percent = (part: number) => Math.floor(part * 100 + 1e-6) / 100;

// The calls that wait for it. What is handed off to it is there to be stored.
const callsTo = (id: string, { nodes, edges }: SimGraph) =>
  edges.filter(
    (edge) => edge.target === id && !isAsyncEdge(edge, nodes.find((node) => node.id === edge.source)),
  );

// The same design with a cache between a component and what calls it.
export function withCache(graph: SimGraph, id: string, hits: number): SimGraph {
  const { preset, defaults } = profileFor(NEW_CACHE.componentId, NEW_CACHE.category);
  const cache = resolveNode({ id: NEW_ID, preset, defaults, overrides: { hitRatio: hits } });
  const moved = new Set(callsTo(id, graph));
  return {
    ...graph,
    nodes: [...graph.nodes, cache],
    edges: [
      ...graph.edges.map((edge) => (moved.has(edge) ? { ...edge, target: NEW_ID } : edge)),
      resolveEdge({ id: NEW_ID, source: NEW_ID, target: id, mode: "sync" }),
    ],
  };
}

export const answering = (graph: SimGraph, cache: string, hits: number): SimGraph => ({
  ...graph,
  nodes: graph.nodes.map((node) => (node.id === cache ? { ...node, hitRatio: hits } : node)),
});

// The cache in front of a component, or where a new one would go, and the most it
// could answer. Null when it can't have one.
export function cachingFor(id: string, graph: SimGraph) {
  const calls = callsTo(id, graph);
  const caches = calls
    .map(({ source }) => graph.nodes.find((node) => node.id === source)!)
    .filter(({ hitRatio }) => hitRatio > 0);
  // With several, none of them decides it alone.
  if (caches.length > 1) return null;
  const [there] = caches as (SimNode | undefined)[];
  const cache = there?.id ?? NEW_ID;
  const design = there ? graph : withCache(graph, id, 0);
  const ordered = orderGraph(design);
  if (!ordered.ok) return null;
  const most = calls.length ? percent(readingIn(design).get(cache)! * FOUND_AT_MOST) : 0;
  const usual = Math.min(most, profileFor(NEW_CACHE.componentId, NEW_CACHE.category).defaults.hitRatio!);
  return { cache, there, design, order: ordered.order, most, usual, links: calls.map((edge) => edge.id) };
}

function* searchCaching(
  id: string,
  graph: SimGraph,
  profile: LoadProfile,
  outages: Outage[],
  watch: string,
): Work<Remedy[]> {
  const caching = cachingFor(id, graph);
  if (!caching) return [];
  const { cache, there, design, most, usual, links } = caching;
  // Callers give up on the cache now, when what is behind it is slow.
  const watched = watch === id ? [id, cache] : [watch];
  const part = relevantTo(watched.at(-1)!, design, outages.map((outage) => outage.id));
  const inPart = new Set(part.nodes.map((node) => node.id));
  const order = caching.order.filter((each) => inPart.has(each));
  const works = (hits: number) => keepsUp(answering(part, cache, hits), order, watched, profile, outages);

  if (!there) {
    let hits: number | null = null;
    if (usual > 0 && (yield* works(usual))) hits = usual;
    else if (most > usual && (yield* works(most))) hits = most;
    return [{ kind: "cache", hits, most, links }];
  }
  const was = there.hitRatio;
  if (most <= was || !(yield* works(most))) return [{ kind: "caching", cache, was, hits: null, most }];
  let low = was;
  let high = most;
  while (high - low > 0.01) {
    const middle = (low + high) / 2;
    if (yield* works(middle)) high = middle;
    else low = middle;
  }
  const hits = Math.min(most, Math.ceil((1 - (1 - high) / ROOM_TO_SPARE) * 100) / 100);
  return [{ kind: "caching", cache, was, hits, most }];
}

// Each of them by itself, found by running the engine again. `keys` are the sizes
// to try, and `copies` is off for what can't have any.
export function* searchRemedies(
  { id, watch = id, keys, copies }: { id: string; watch?: string; keys: SizeKey[]; copies: boolean },
  graph: SimGraph,
  profile: LoadProfile,
  outages: Outage[] = [],
): Work<Remedy[]> {
  const node = graph.nodes.find((each) => each.id === id)!;
  let key = keys[0];
  let size: number | null = null;
  for (key of keys) {
    size = yield* searchSize(key, id, graph, profile, outages, watch);
    if (size !== null) break;
  }
  const caching = yield* searchCaching(id, graph, profile, outages, watch);
  const remedies: Remedy[] = [{ kind: "machine", key, size }, ...caching];
  if (!copies) return remedies;
  const most = node.oneWriter ? MOST_READERS + 1 : Infinity;
  const count = yield* searchSize("instances", id, graph, profile, outages, watch, most);
  return [...remedies, { kind: "copies", count, writes: 1 - readingIn(graph).get(id)! }];
}
