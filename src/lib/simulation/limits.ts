import { tooFewPartitions, worthOf } from "./copies";
import { mostCopies, scales } from "./autoscale";
import { byPlaces } from "./hold";
import { STEADY, type LoadProfile } from "./load-profile";
import { orderGraph } from "./graph";
import { framesOf, roundUp, type Run, type Work } from "./recording";
import type { Frame, SimGraph, SimNode } from "./types";

// The most traffic a design can keep up with, and what stops it there.
export interface Limit {
  id: string;
  // Its own capacity, what it can hold at once, or the rate it was set to let
  // through.
  kind: "size" | "places" | "rate";
  // Times the normal traffic, and the requests a second that is.
  factor: number;
  rate: number;
  // What it is asked for at the normal traffic: a rate, or a number at once.
  demand: number;
  // The part of all requests that gets to this component.
  share: number;
}

export interface Climb {
  // Lowest first. Each one counts only once those before it have room.
  limits: Limit[];
  load: LoadProfile;
  // The second the first limit is reached, and where playing stops.
  at: number;
  stop: number;
}

const CLIMB_S = 100;
// Long enough after the limit to see requests being lost.
const AFTER_S = 8;
const PLENTY = 1e6;
// Limits this close count as one, or making room would change nothing.
const CLOSE = 1.05;
const SETTLED_S = 10;
const ROOM = 1.3;
const MOST_COPIES = 10_000;

// With every copy a component may add, because adding them takes only time.
export const atMost = (graph: SimGraph): SimGraph => ({
  ...graph,
  nodes: graph.nodes.map((node) =>
    scales(node) ? { ...node, instances: mostCopies(node), maxInstances: 0 } : node,
  ),
});

const copiesOf = (node: SimNode) => (scales(node) ? mostCopies(node) : node.instances);

// Without retries and breakers nothing waits, so traffic that has stopped
// changing stays that way.
function* demandOf(graph: SimGraph): Work<Frame[]> {
  const ordered = orderGraph(graph);
  if (!ordered.ok) return [];
  const patient = graph.edges.some((edge) => edge.retries > 0 || edge.breakerThreshold > 0);
  const frames: Frame[] = [];
  for (const frame of framesOf(graph, ordered.order, STEADY, [], false)) {
    frames.push(frame);
    yield frame;
    const past = frames[frames.length - 1 - SETTLED_S];
    const same = ({ id }: SimNode) => {
      const [now, then] = [frame.nodes[id], past.nodes[id]];
      return (
        Math.abs(now.offered - then.offered) <= 1e-9 * now.offered &&
        Math.abs((now.held ?? 0) - (then.held ?? 0)) <= 1e-4 * (now.held ?? 0)
      );
    };
    if (!patient && past && graph.nodes.every(same)) break;
  }
  return frames;
}

// Until something is full, everything grows in step with the traffic. So one
// run in which nothing can fill up says how much would reach each component.
export function* findLimits(graph: SimGraph): Work<Limit[]> {
  const roomy = {
    ...graph,
    nodes: graph.nodes.map((node) => ({
      ...node,
      capacity: node.capacity * PLENTY,
      atOnce: node.atOnce * PLENTY,
      maxInstances: 0,
      rateLimit: 0,
    })),
  };
  const frames = yield* demandOf(roomy);
  const sent = Math.max(0, ...frames.map(({ totals }) => totals.generated));
  return graph.nodes
    .filter((node) => node.role !== "source")
    .flatMap((node) => {
      const offered = Math.max(0, ...frames.map(({ nodes }) => nodes[node.id].offered));
      if (offered <= 0) return [];
      const limit = (kind: Limit["kind"], most: number, demand = offered): Limit => ({
        id: node.id,
        kind,
        factor: most / demand,
        rate: (most / demand) * sent,
        demand,
        share: offered / sent,
      });
      const copies = Math.min(copiesOf(node), node.useful);
      const reading = frames.at(-1)!.nodes[node.id].reading ?? node.reading;
      // Its own work takes places, and so does waiting for what it calls.
      const held = Math.max(
        byPlaces(node) ? (offered * node.latencyMs) / 1000 : 0,
        ...frames.map(({ nodes }) => nodes[node.id].held ?? 0),
      );
      const size = limit("size", node.capacity * worthOf(copies, node, reading));
      const places = held > 0 ? limit("places", node.atOnce * copies, held) : size;
      return [
        places.factor <= size.factor ? places : size,
        ...(node.rateLimit > 0 ? [limit("rate", node.rateLimit)] : []),
      ];
    })
    .filter(({ factor }) => Number.isFinite(factor))
    .sort((a, b) => a.factor - b.factor);
}

// Climbs from the normal traffic, or from below the limit if that is lower.
export function climbTo(limits: Limit[]): LoadProfile {
  if (!limits.length) return STEADY;
  const { factor } = limits[0];
  return { kind: "ramp", startS: 0, durationS: CLIMB_S, from: Math.min(1, factor / 2), to: factor * 1.25 };
}

export function climbOf(limits: Limit[], load: LoadProfile, { frames }: Pick<Run, "frames">): Climb {
  const reached = limits.length
    ? frames.findIndex(({ totals }) => totals.generated >= limits[0].rate) + 1
    : 0;
  const at = reached || 1;
  return { limits, load, at, stop: Math.min(frames.length, at + AFTER_S) };
}

// The queues whose partitions have to grow along, for those copies to get work.
export const alongWith = (graph: SimGraph, id: string, { instances, maxInstances }: Roomier) => {
  const count = maxInstances ?? instances;
  if (!count) return [];
  return tooFewPartitions(id, graph, count).map((queue) => ({ queue, partitions: count }));
};

export type Roomier = Partial<
  Pick<SimNode, "capacity" | "atOnce" | "instances" | "maxInstances" | "rateLimit">
>;

// The limits that are reached together, first.
export const reached = (limits: Limit[]) =>
  limits.filter(({ factor }) => factor <= limits[0].factor * CLOSE);

// How far one of those has to get: past it, but not past the next. The others that
// are reached with it are out of the way, because they get room too.
export function roomToTry(graph: SimGraph, limits: Limit[], id: string) {
  const along = new Set(reached(limits).map((limit) => limit.id).filter((each) => each !== id));
  const next = limits[reached(limits).length];
  const factor = Math.min((limits[0].factor * 2) / ROOM, (next?.factor ?? Infinity) * 0.98);
  const load: LoadProfile = { kind: "step", startS: 0, factor };
  const nodes = atMost(graph).nodes.map((node) =>
    along.has(node.id)
      ? { ...node, capacity: node.capacity * PLENTY, atOnce: node.atOnce * PLENTY, rateLimit: 0 }
      : node,
  );
  return { graph: { ...graph, nodes }, load, rate: (limits[0].rate / limits[0].factor) * factor };
}

// Enough for one of those to pass the next with room to spare, and no more
// than twice what it was. `copies` is for components that can have more.
export function roomFor(graph: SimGraph, limits: Limit[], limit: Limit, copies: boolean): Roomier {
  const node = graph.nodes.find(({ id }) => id === limit.id)!;
  const next = limits[reached(limits).length];
  const factor = Math.min(limits[0].factor * 2, (next?.factor ?? Infinity) * ROOM);
  const needed = factor * limit.demand;
  if (limit.kind === "rate") return { rateLimit: roundUp(needed) };
  const key = limit.kind === "places" ? "atOnce" : "capacity";
  // What it can take now, for each unit of what is set.
  if (!copies) return { [key]: roundUp((needed * node[key]) / (limit.factor * limit.demand)) };
  const count = Math.min(MOST_COPIES, Math.ceil(needed / node[key]));
  return scales(node)
    ? { maxInstances: Math.max(count, mostCopies(node)) }
    : { instances: Math.max(count, node.instances) };
}
