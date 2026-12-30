import type { LoadProfile } from "./load-profile";
import { record, type Run, type Work } from "./recording";
import type { Outage } from "./run-settings";
import { slownessOf, SOME_WAITING, waitOf } from "./slowness";
import type { RunSummary } from "./summary";
import type { SimGraph } from "./types";

// A slow call that nobody has to wait for, and what that does to the slowest 1%.
export interface CarryOn {
  link: string;
  from: string;
  to: string;
  before: number;
  after: number;
}

export type Seen = Pick<Run, "graph" | "summary">;

// Faster than this feels instant already.
const SLOW_MS = 100;
// Less of a difference isn't worth what it costs.
const WORTH_IT = 0.75;

const LEAST_LOST = 1;

const lostIn = ({ generated, succeeded, lost }: RunSummary) => generated - succeeded + lost;

const without = (graph: SimGraph, link: string): SimGraph => ({
  ...graph,
  edges: graph.edges.map((edge) => (edge.id === link ? { ...edge, mode: "async" } : edge)),
});

// The call to leave out of the wait, before it is known whether that helps.
export function slowCallIn({ graph, summary }: Seen) {
  const latency = summary?.latency;
  const slowness = slownessOf(latency);
  if (!latency || !slowness) return null;
  const { slowest } = slowness;
  // Waiting for a turn is helped by more room, and nobody loses anything by that.
  if (slowest.ownMs < SLOW_MS || waitOf(slowest) >= slowest.ownMs * SOME_WAITING) return null;
  const caller = latency.path[latency.path.indexOf(slowest) - 1];
  const link = graph.edges.find(({ source, target, mode }) => source === caller?.id && target === slowest.id && mode !== "async");
  const sends = graph.nodes.find(({ id }) => id === caller?.id)?.role === "source";
  if (!link || sends) return null;
  return { link: link.id, from: caller.id, to: slowest.id };
}

// Plays the run again without that wait. Null when it makes no real difference.
export function* searchCarryOn(run: Seen, load: LoadProfile, outages: Outage[] = []): Work<CarryOn | null> {
  const call = slowCallIn(run);
  if (!call) return null;
  const { summary } = yield* record(without(run.graph, call.link), load, outages);
  const before = run.summary!.latency!.p99;
  const after = summary?.latency?.p99;
  if (after === undefined || after > before * WORTH_IT) return null;
  // Faster is no use when something gets lost by it, because nobody would be told.
  if (lostIn(summary!) > lostIn(run.summary!) + LEAST_LOST) return null;
  return { ...call, before, after };
}
