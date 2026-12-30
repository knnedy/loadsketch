import { worthOf } from "./copies";
import type { Outage } from "./run-settings";
import type { Frame, NodeFrame, SimGraph, SimNode } from "./types";

// Each request takes longer, and it still does as many at once. So it finishes
// fewer in a second.
const slower = (node: SimNode, times: number): SimNode => ({
  ...node,
  latencyMs: node.latencyMs * times,
  capacity: node.capacity / times,
  power: node.power / times,
});

// A component as it was at one moment of a run.
export const asIn = (node: SimNode, now: NodeFrame | undefined) =>
  now?.slow ? slower(node, now.slow) : node;

export const timesSlower = (times: number) => `${Number(times.toFixed(1)).toLocaleString("en")} times slower`;

// Gives the design as it is while some components are slow. The same ones give
// the same design again, so the engine prepares each only once.
export function slowing(graph: SimGraph) {
  const known = new Map<string, SimGraph>();
  return (now: Outage[]): SimGraph => {
    const slow = new Map(now.flatMap(({ id, slow }) => (slow ? [[id, slow]] : [])));
    if (slow.size === 0) return graph;
    const key = JSON.stringify([...slow]);
    const found = known.get(key) ?? {
      ...graph,
      nodes: graph.nodes.map((node) => (slow.has(node.id) ? slower(node, slow.get(node.id)!) : node)),
    };
    known.set(key, found);
    return found;
  };
}

// Says so in the frame, with what each can take for as long as it lasts.
export function markSlow(frame: Frame, now: Outage[], { nodes }: SimGraph) {
  for (const { id, slow } of now) {
    const here = frame.nodes[id];
    const node = slow && nodes.find((each) => each.id === id);
    if (!node || !here) continue;
    here.slow = slow;
    const limit = node.capacity * (here.copies ?? worthOf(node.instances, node, here.reading ?? node.reading));
    if (Number.isFinite(limit)) here.limit ??= limit;
  }
}
