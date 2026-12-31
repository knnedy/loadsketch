import type { EdgeFrame, Frame, NodeFrame } from "./types";

function nodeOver(id: string, ticks: Frame[]): NodeFrame {
  const now: NodeFrame = { ...ticks[ticks.length - 1].nodes[id] };
  let [offered, admitted, served, dropped, limited] = [0, 0, 0, 0, 0];
  let [unavailable, timedOut, utilization, good, returned] = [0, 0, 0, 0, 0];
  for (const { nodes } of ticks) {
    const node = nodes[id];
    offered += node.offered;
    admitted += node.admitted;
    served += node.served;
    dropped += node.dropped;
    limited += node.limited;
    unavailable += node.unavailable;
    timedOut += node.timedOut;
    utilization += node.utilization;
    good += node.offered * node.success;
    returned += node.returned ?? 0;
  }
  const count = ticks.length;
  now.offered = offered / count;
  now.admitted = admitted / count;
  now.served = served / count;
  now.dropped = dropped / count;
  now.limited = limited / count;
  now.unavailable = unavailable / count;
  now.timedOut = timedOut / count;
  now.utilization = utilization / count;
  if (offered > 0) now.success = Math.min(1, good / offered);
  if (returned > 0) now.returned = returned / count;
  return now;
}

function edgeOver(id: string, ticks: Frame[]): EdgeFrame {
  const now: EdgeFrame = { ...ticks[ticks.length - 1].edges[id] };
  let [flow, retry, blocked, failed, rejected, late] = [0, 0, 0, 0, 0, 0];
  for (const { edges } of ticks) {
    const edge = edges[id];
    flow += edge.flow;
    retry += edge.retry;
    blocked += edge.blocked;
    failed += edge.failed;
    rejected += edge.rejected;
    late += edge.late ?? 0;
  }
  const count = ticks.length;
  now.flow = flow / count;
  now.retry = retry / count;
  now.blocked = blocked / count;
  now.failed = failed / count;
  now.rejected = rejected / count;
  if (late > 0) now.late = late / count;
  return now;
}

// One second out of its ticks. Rates are the average of all of them, because
// retries come in waves that one tick can miss. The rest is as it was at the end.
export function secondOf(ticks: Frame[]): Frame {
  const last = ticks[ticks.length - 1];
  const nodes: Frame["nodes"] = {};
  for (const id in last.nodes) nodes[id] = nodeOver(id, ticks);
  const edges: Frame["edges"] = {};
  for (const id in last.edges) edges[id] = edgeOver(id, ticks);
  const totals = { ...last.totals };
  for (const key of Object.keys(totals) as (keyof typeof totals)[]) {
    totals[key] = ticks.reduce((sum, tick) => sum + tick.totals[key], 0) / ticks.length;
  }
  return { t: last.t, nodes, edges, totals };
}
