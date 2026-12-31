import { orderGraph } from "./graph";
import { lastingIn, overloadedIn } from "./lasting";
import type { LoadProfile } from "./load-profile";
import { record, type Work } from "./recording";
import type { Remedy } from "./remedies";
import type { Outage } from "./run-settings";
import type { SimEdge, SimGraph } from "./types";

// What Envoy and Finagle allow is 20%. Behind a cache even that is a lot.
export const RETRY_LIMIT = 0.1;

const withLinks = (graph: SimGraph, links: string[], patch: Partial<SimEdge>): SimGraph => ({
  ...graph,
  edges: graph.edges.map((edge) => (links.includes(edge.id) ? { ...edge, ...patch } : edge)),
});

// The same run with fewer retries, and with none. `over` is the second by which
// it is over, 0 when it never starts, and null when it doesn't end.
export function* searchFewerRetries(
  { id, links }: { id: string; links: string[] },
  graph: SimGraph,
  profile: LoadProfile,
  outages: Outage[] = [],
): Work<Remedy[]> {
  if (!orderGraph(graph).ok) return [];
  function* overAt(links: string[], patch: Partial<SimEdge>): Work<number | null> {
    const { frames, graph: played } = yield* record(withLinks(graph, links, patch), profile, outages);
    if (lastingIn({ graph: played, frames }, String) || overloadedIn(id, frames.slice(-10))) return null;
    const last = frames.findLastIndex((frame) => overloadedIn(id, [frame]));
    return last < 0 ? 0 : last + 2;
  }
  const remedies: Remedy[] = [];
  // A link that is limited as much already stays as it is.
  const free = graph.edges
    .filter((edge) => links.includes(edge.id) && !(edge.retryLimit > 0 && edge.retryLimit <= RETRY_LIMIT))
    .map((edge) => edge.id);
  if (free.length > 0) remedies.push({ kind: "limit", links: free, over: yield* overAt(free, { retryLimit: RETRY_LIMIT }) });
  remedies.push({ kind: "stop", links, over: yield* overAt(links, { retries: 0 }) });
  return remedies;
}
