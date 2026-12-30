import { boxOf } from "./placement";
import type { AppEdge, AppNode, TopologyNodeData } from "./types";

type Part = AppNode & { data: TopologyNodeData };

const isPart = (node: AppNode): node is Part => node.type === "component";
export const sends = (node: AppNode): node is Part => isPart(node) && node.data.category === "client";

// Where traffic would come in: the first component from the left that nothing
// calls yet. Null when there is nothing but clients.
export function entryOf(nodes: AppNode[], edges: AppEdge[]): Part | null {
  const parts = nodes.filter(isPart).filter((node) => !sends(node));
  const called = new Set(edges.map(({ target }) => target));
  const open = parts.filter(({ id }) => !called.has(id));
  const left = (node: Part) => boxOf(node, nodes).x;
  return (open.length ? open : parts).toSorted((a, b) => left(a) - left(b))[0] ?? null;
}
