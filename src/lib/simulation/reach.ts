import { readingIn } from "./copies";
import { findingsOf } from "./findings";
import { checkGoal, type Goal, type GoalResult } from "./goal";
import type { LoadProfile } from "./load-profile";
import {
  record,
  ROOM_TO_SPARE,
  searchSmallest,
  sizesToTry,
  sizeUp,
  withSize,
  type Run,
  type SizeKey,
  type Work,
} from "./recording";
import { answering, cachingFor, MOST_READERS, withCache, type Remedy } from "./remedies";
import type { Outage } from "./run-settings";
import { slownessOf, SOME_WAITING, waitOf } from "./slowness";
import type { SimGraph } from "./types";

// What stands between a run and its goal.
export interface Blame {
  // Tight: averages say it is fine, but a short burst could fill it up.
  why: "lost" | "slow" | "tight";
  id: string;
  // Where more room helps, when it does anywhere.
  grow: string | null;
}

// More is lost than comes too late, or the other way around.
export function blameFor(run: Run, { late, lost, tight }: GoalResult): Blame | null {
  if (tight) return { why: "tight", id: tight, grow: tight };
  const { problem } = findingsOf(run, new Map());
  if (problem && !problem.covered && lost >= late) {
    return { why: "lost", id: problem.id, grow: problem.fix?.kind === "grow" ? problem.fix.id : null };
  }
  const latency = run.summary?.latency;
  const slowness = slownessOf(latency);
  if (!latency || !slowness) return null;
  const waits = latency.path
    .filter((hop) => waitOf(hop) >= hop.ownMs * SOME_WAITING)
    .sort((a, b) => waitOf(b) - waitOf(a));
  return { why: "slow", id: slowness.slowest.id, grow: waits[0]?.id ?? null };
}

export interface Size {
  id: string;
  key: SizeKey;
  size: number;
}

// One way to reach the goal, and what else has to grow for it.
export interface Way {
  remedy: Remedy;
  more: Size[];
  // What is in the way once this one can't do more, when it isn't enough.
  stuck?: string;
}

export interface Ask {
  goal: Goal;
  // Where to start, and what to try there.
  id: string;
  keys: SizeKey[];
  // For a database: more caching and, where it can have them, copies too.
  ways: boolean;
  copies: boolean;
  // What gets more copies and not a bigger machine.
  copied: string[];
}

// Once the first thing has room, the next one can be in the way.
const MOST_STEPS = 5;
// Sizes are rounded up after this, so it needs no more.
const FINE = 0.06;
const CLOSE_HITS = 0.02;

// The ways to reach a goal, each played to the end before it is offered.
export function* searchReach(
  { goal, id, keys, ways, copies, copied }: Ask,
  graph: SimGraph,
  profile: LoadProfile,
  outages: Outage[] = [],
): Work<Way[]> {
  // What was in the way in the last design that was tried.
  let last: string | undefined;
  function* judge(design: SimGraph) {
    const run = yield* record(design, profile, outages);
    const result = checkGoal(run.frames, design, goal);
    const met = result?.verdict === "met";
    const blame = result && !met ? blameFor(run, result) : null;
    last = blame ? (blame.grow ?? blame.id) : undefined;
    return { met, run, next: blame?.grow ?? null };
  }
  // Whether it is no longer this one that is in the way.
  let enough = false;
  function* clears(design: SimGraph, each: string) {
    const { met, next } = yield* judge(design);
    if (met || (next !== null && next !== each)) enough = met;
    return met || (next !== null && next !== each);
  }
  function* grow(design: SimGraph, each: string, key: SizeKey, most = Infinity): Work<number | null> {
    const node = design.nodes.find((item) => item.id === each)!;
    const works = (value: number) => clears(withSize(design, design, each, key, value), each);
    const found = yield* searchSmallest(key, node, works, most, FINE);
    if (found === null) return null;
    // With just enough for now, it would be in the way again once the next one can do more.
    return Math.min(most, sizeUp(key, enough ? found : found * ROOM_TO_SPARE));
  }
  // Makes room for whatever is in the way after that, until the goal is reached.
  function* rest(design: SimGraph): Work<Size[] | null> {
    const more = new Map<string, Size>();
    for (let step = 0; step <= MOST_STEPS; step++) {
      const { met, run, next } = yield* judge(design);
      if (met) return [...more.values()];
      const node = design.nodes.find((each) => each.id === next);
      // A cache that is only being tried has no size to set yet.
      if (!node || step === MOST_STEPS || !graph.nodes.some((each) => each.id === next)) return null;
      let size: number | null = null;
      for (const key of sizesToTry(node, run.frames, copied.includes(node.id))) {
        const most = key === "instances" && node.oneWriter ? MOST_READERS + 1 : Infinity;
        size = yield* grow(design, node.id, key, most);
        if (size === null) continue;
        more.set(node.id, { id: node.id, key, size });
        design = withSize(design, design, node.id, key, size);
        break;
      }
      if (size === null) return null;
    }
    return null;
  }

  function* bigger(key: SizeKey, most?: number): Work<{ size: number; more: Size[] } | null> {
    const size = yield* grow(graph, id, key, most);
    const more = size === null ? null : yield* rest(withSize(graph, graph, id, key, size));
    if (size === null || !more) return null;
    // It can have been in the way once more.
    const again = more.find((each) => each.id === id);
    if (again && again.key !== key) return null;
    return { size: again?.size ?? size, more: more.filter((each) => each !== again) };
  }

  let key = keys[0];
  let machine: { size: number; more: Size[] } | null = null;
  for (key of keys) {
    machine = yield* bigger(key);
    if (machine) break;
  }
  const found: Way[] = [{ remedy: { kind: "machine", key, size: machine?.size ?? null }, more: machine?.more ?? [], ...(!machine && { stuck: last }) }];
  if (!ways) return found;

  const caching = cachingFor(id, graph);
  if (caching) {
    const { cache, there, most, usual, links } = caching;
    const was = there?.hitRatio ?? 0;
    const cached = (hits: number) => (there ? answering(graph, cache, hits) : withCache(graph, id, hits));
    const tries = there ? [] : [usual, most];
    if (there && most > was && (yield* clears(cached(most), id))) {
      let low = was;
      let high = most;
      while (high - low > CLOSE_HITS) {
        const middle = (low + high) / 2;
        if (yield* clears(cached(middle), id)) high = middle;
        else low = middle;
      }
      tries.push(Math.min(most, Math.ceil(high * 100) / 100), most);
    }
    let hits: number | null = null;
    let more: Size[] | null = null;
    for (const each of new Set(tries)) {
      if (each <= was) continue;
      more = yield* rest(cached(each));
      if (!more) continue;
      hits = each;
      break;
    }
    found.push({
      remedy: there ? { kind: "caching", cache, was, hits, most } : { kind: "cache", hits, most, links },
      more: more ?? [],
      ...(!more && { stuck: last }),
    });
  }
  if (!copies) return found;
  const node = graph.nodes.find((each) => each.id === id)!;
  const more = yield* bigger("instances", node.oneWriter ? MOST_READERS + 1 : undefined);
  const writes = 1 - readingIn(graph).get(id)!;
  return [...found, { remedy: { kind: "copies", count: more?.size ?? null, writes }, more: more?.more ?? [], ...(!more && { stuck: last }) }];
}
