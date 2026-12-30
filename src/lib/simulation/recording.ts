import { mostCopies, scales } from "@/lib/simulation/autoscale";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { failingShare } from "@/lib/simulation/damage";
import { orderGraph, sendersIn } from "@/lib/simulation/graph";
import { loadFactorAt, type LoadProfile } from "@/lib/simulation/load-profile";
import { relevantTo } from "@/lib/simulation/relevant";
import { SECONDS, type Outage } from "@/lib/simulation/run-settings";
import { markSlow, slowing } from "@/lib/simulation/slow";
import { DT, createState, skip, step } from "@/lib/simulation/step";
import {
  REFUSAL_FLOOR,
  summarizeRun,
  type RunSummary,
} from "@/lib/simulation/summary";
import { tooFewPartitions, worthOf } from "@/lib/simulation/copies";
import { byPlaces, finishes } from "@/lib/simulation/hold";
import { isBehind } from "@/lib/simulation/verdict";
import type {
  Frame,
  NodeFrame,
  SimEdge,
  SimGraph,
  SimNode,
} from "@/lib/simulation/types";

const TICKS_PER_SECOND = Math.round(1 / DT);

export interface Run {
  graph: SimGraph;
  // One frame per simulated second.
  frames: Frame[];
  summary: RunSummary | null;
  // The diagram has a loop, whose work arrives one step later.
  looped: boolean;
}

// Work that hands over one simulated second at a time, so a long run can be
// spread out or dropped halfway.
export type Work<T> = Generator<Frame, T, void>;

export function finish<T>(work: Work<T>): T {
  let next = work.next();
  while (!next.done) next = work.next();
  return next.value;
}

export function* framesOf(
  graph: SimGraph,
  order: string[],
  profile: LoadProfile,
  outages: Outage[],
): Generator<Frame, void, void> {
  let state = createState();
  const sending = new Set(sendersIn(graph));
  const designAt = slowing({
    ...graph,
    nodes: graph.nodes.map((node) => (node.role === "source" && !sending.has(node) ? { ...node, rps: 0 } : node)),
  });
  for (let second = 0; second < SECONDS; second++) {
    for (let i = 1; i <= TICKS_PER_SECOND; i++) {
      const at = state.tick / TICKS_PER_SECOND;
      const now = outages.filter(({ from, until }) => at >= from && at < until);
      const down = new Set(now.filter(({ copies, slow }) => !copies && !slow).map(({ id }) => id));
      const lost = new Map(now.flatMap(({ id, copies }) => (copies ? [[id, copies]] : [])));
      const load = loadFactorAt(profile, state.tick);
      const design = designAt(now);
      if (i < TICKS_PER_SECOND) {
        state = skip(design, order, state, load, down, lost);
        continue;
      }
      const result = step(design, order, state, load, down, lost);
      state = result.state;
      markSlow(result.frame, now, design);
      yield result.frame;
    }
  }
}

export const emptyRun = (graph: SimGraph): Run => ({
  graph,
  frames: [],
  summary: null,
  looped: false,
});

export function* record(
  graph: SimGraph,
  profile: LoadProfile,
  outages: Outage[] = [],
): Work<Run> {
  const ordered = orderGraph(graph);
  if (!ordered.ok || !sendersIn(graph).length) {
    return emptyRun(graph);
  }
  const frames: Frame[] = [];
  for (const frame of framesOf(graph, ordered.order, profile, outages)) {
    frames.push(frame);
    yield frame;
  }
  return {
    graph,
    frames,
    summary: summarizeRun(frames, graph),
    looped: ordered.looped.length > 0,
  };
}

// Plays the whole run at once, so any moment of it can be shown.
export const recordRun = (
  graph: SimGraph,
  profile: LoadProfile,
  outages: Outage[] = [],
) => finish(record(graph, profile, outages));

// Rounds up to a value people would type: 612 becomes 650.
export function roundUp(value: number) {
  const unit = 10 ** Math.floor(Math.log10(value)) / 2;
  return Math.max(10, Math.ceil(value / unit) * unit);
}

// Running at exactly the limit breaks on the next small rise, so a suggested
// size leaves about a quarter free.
export const ROOM_TO_SPARE = 1.3;
const LARGEST = 64;

export type SizeKey = "capacity" | "atOnce" | "instances" | "maxInstances";

const isCopies = (key: SizeKey) => key === "instances" || key === "maxInstances";
const ALL_TAKEN = 0.95;
// A few answers always take very long, whatever the size.
const SELDOM = 0.01;

const sized = (node: SimNode, key: SizeKey, value: number): SimNode =>
  key === "atOnce"
    ? { ...node, atOnce: value, capacity: finishes(node.power, { ...node, atOnce: value }) }
    : { ...node, [key]: value, ...(isCopies(key) && { useful: Math.max(node.useful, value) }) };

// What to try, in order. More room to grow comes first, if it ran out of that.
// Copies that come too late need more of them from the start.
export function sizesToTry(node: SimNode, frames: Frame[], copies: boolean): SizeKey[] {
  if (!copies) {
    const taken = frames.some(({ nodes }) => {
      const { held = 0, places = Infinity } = nodes[node.id];
      return held >= places * ALL_TAKEN;
    });
    if (node.power === Infinity) return ["atOnce"];
    return byPlaces(node) || taken ? ["atOnce", "capacity"] : ["capacity"];
  }
  if (!scales(node)) return ["instances"];
  const full = frames.some(({ nodes }) => {
    const { copies: ready = 0, starting = 0 } = nodes[node.id];
    return ready + starting >= mostCopies(node);
  });
  return full ? ["maxInstances", "instances"] : ["instances"];
}

// Whether these stop losing requests and answering too late, and nothing is left
// at the first one. The first refusal settles it, so the rest of that run is skipped.
export function* keepsUp(
  graph: SimGraph,
  order: string[],
  watched: string[],
  profile: LoadProfile,
  outages: Outage[],
): Work<boolean> {
  const inbound = graph.edges.filter(({ target }) => watched.includes(target));
  const lines: NodeFrame[] = [];
  for (const frame of framesOf(graph, order, profile, outages)) {
    yield frame;
    const tooMuch = ({ id }: SimEdge) => {
      const { rejected, late = 0, flow } = frame.edges[id];
      return rejected >= REFUSAL_FLOOR || late >= Math.max(REFUSAL_FLOOR, flow * SELDOM);
    };
    if (inbound.some(tooMuch)) return false;
    lines.push(frame.nodes[watched[0]]);
  }
  // What is left at the end came in faster than it went out.
  return !isBehind(lines.at(-1)!, lines.at(-11)!, outages.length > 0);
}

// The same design with another size for one component. More copies of a worker need
// as many partitions to read from.
export function withSize(graph: SimGraph, all: SimGraph, id: string, key: SizeKey, value: number): SimGraph {
  const few = isCopies(key) ? new Set(tooFewPartitions(id, all, value)) : new Set();
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      node.id === id ? sized(node, key, value) : few.has(node) ? { ...node, partitions: value } : node,
    ),
  };
}

// The smallest size that works, or null when none does. `fine` is how close it gets,
// as a part of the size there is now.
export function* searchSmallest(
  key: SizeKey,
  found: SimNode,
  works: (value: number) => Work<boolean>,
  most = Infinity,
  fine = 0.02,
): Work<number | null> {
  const now = key === "maxInstances" ? mostCopies(found) : found[key];
  // Copies without a partition do nothing yet.
  const start = isCopies(key) ? Math.min(now, found.useful) : now;
  const whole = key !== "capacity";
  const smallest = isCopies(key) ? 1 : Math.max(whole ? 1 : 0, start * fine);
  const middleOf = (low: number, high: number) =>
    whole ? Math.floor((low + high) / 2) : (low + high) / 2;
  if (start >= most) return null;
  let low = start;
  let high = Math.min(start * 2, most);
  while (!(yield* works(high))) {
    if (high >= most) return null;
    low = high;
    high = Math.min(high * 2, most);
    if (high >= start * LARGEST) return null;
  }
  while (high - low > smallest) {
    const middle = middleOf(low, high);
    if (yield* works(middle)) high = middle;
    else low = middle;
  }
  return high;
}

// A size people would type, and no smaller.
export const sizeUp = (key: SizeKey, value: number) => (isCopies(key) || value < 10 ? Math.ceil(value) : roundUp(value));

// The capacity or number of copies at which a component stops losing requests
// or answering too late, found by running the engine again. Null when no size does it.
export function* searchSize(
  key: SizeKey,
  id: string,
  graph: SimGraph,
  profile: LoadProfile,
  outages: Outage[] = [],
  // Where requests are being refused, when that is somewhere else.
  watch = id,
  most = Infinity,
): Work<number | null> {
  const ordered = orderGraph(graph);
  if (!ordered.ok) return null;
  const part = relevantTo(watch, graph, outages.map((outage) => outage.id));
  const inPart = new Set(part.nodes.map((node) => node.id));
  const order = ordered.order.filter((each) => inPart.has(each));
  const works = (value: number) =>
    keepsUp(withSize(part, graph, id, key, value), order, [watch], profile, outages);
  const found = graph.nodes.find((node) => node.id === id)!;
  const high = yield* searchSmallest(key, found, works, most);
  return high === null ? null : Math.min(most, sizeUp(key, high * ROOM_TO_SPARE));
}

export const findSize = (...args: Parameters<typeof searchSize>) =>
  finish(searchSize(...args));

export type Health = "idle" | "fine" | "warm" | "hot";

export function healthOf(now: NodeFrame | undefined): Health {
  if (now?.down) return "hot";
  if (!now || now.offered < 0.5) return "idle";
  if (now.dropped >= 0.5 || now.timedOut >= 0.5) return "hot";
  if (now.lost || now.slow) return "warm";
  return now.queue >= 1 || now.utilization >= 0.85 ? "warm" : "fine";
}

// With the copies there are at that moment, when their number changes.
export const limitOf = (node: SimNode, now?: NodeFrame) =>
  now?.limit ?? node.capacity * (now?.copies ?? worthOf(node.instances, node, node.reading));

// Nothing comes in and nothing is left to do, so there is no load or time to show.
export const isUnused = ({ offered, served, queue, down }: NodeFrame) =>
  !down && offered === 0 && served === 0 && queue < 1;

export const perSecond = (value: number) => `${formatRateCompact(value)}/s`;

export interface Reading {
  health: Health;
  // The one thing worth saying about this component right now.
  value: string;
  // A second, quieter figure, when the first isn't already the traffic.
  detail: string;
}

export function readingOf(node: SimNode, now: NodeFrame | undefined): Reading {
  const health = healthOf(now);
  const rate = perSecond(now?.offered ?? 0);
  if (!now) return { health, value: "–", detail: "" };
  if (node.role === "source") return { health, value: rate, detail: failingShare(now) };
  if (now.down) return { health, value: "Down", detail: rate };
  if (isUnused(now)) return { health, value: "No traffic", detail: "" };
  const lost = now.dropped + now.timedOut;
  if (lost >= 0.5) {
    return { health, value: `Losing ${perSecond(lost)}`, detail: rate };
  }
  if (now.queue >= 1) {
    const value = `${formatRateCompact(Math.round(now.queue))} waiting`;
    return { health, value, detail: rate };
  }
  // Outside services have no limit, so they show calls and not a load.
  if (!Number.isFinite(limitOf(node))) return { health, value: rate, detail: "" };
  const load = Math.round(Math.min(1, now.utilization) * 100);
  return { health, value: `${load}%`, detail: rate };
}

export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
