import { isPart } from "@/lib/topology/kinds";
import type { TopologyState } from "./types";

// What a new component goes after: the one that is selected, or else the one
// that was added last.
export function followedIn({ nodes, edges, last }: Pick<TopologyState, "nodes" | "edges" | "last">) {
  const chosen = nodes.filter((node) => node.selected);
  if (chosen.length) {
    const parts = chosen.filter(isPart);
    return parts.length === 1 ? parts[0].id : undefined;
  }
  if (edges.some((edge) => edge.selected)) return undefined;
  return nodes.find((node) => node.id === last && isPart(node))?.id;
}
