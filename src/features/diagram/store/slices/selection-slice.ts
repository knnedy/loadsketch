import { EdgeChangeset, NodeChangeset } from "@xyflow/react";
import type { StateCreator } from "zustand";
import type { AppEdge, AppNode } from "@/lib/topology/types";
import type { SelectionSlice, TopologyState } from "../types";

export const createSelectionSlice: StateCreator<
  TopologyState,
  [["temporal", unknown]],
  [],
  SelectionSlice
> = (set, get) => ({
  // React Flow's own `selected` flags are the selection. Changing them is
  // never an undo step.
  select: (nodeIds, edgeIds = []) => {
    const changes = (items: (AppNode | AppEdge)[], ids: string[]) =>
      items
        .filter((item) => !!item.selected !== ids.includes(item.id))
        .map(({ id }) => ({
          type: "select" as const,
          id,
          selected: ids.includes(id),
        }));
    const { nodes, edges, onNodesChange, onEdgesChange } = get();
    onNodesChange(new NodeChangeset<AppNode>(changes(nodes, nodeIds)));
    onEdgesChange(new EdgeChangeset<AppEdge>(changes(edges, edgeIds)));
  },
  deleteSelection: () => {
    const { nodes, edges } = get();
    const removedNodeIds = new Set(
      nodes.filter((n) => n.selected).map((n) => n.id),
    );
    const removedEdgeIds = new Set(
      edges.filter((e) => e.selected).map((e) => e.id),
    );
    if (removedNodeIds.size === 0 && removedEdgeIds.size === 0) return;

    const removedGroups = new Map(
      nodes
        .filter((n) => n.type === "group-container" && removedNodeIds.has(n.id))
        .map((n) => [n.id, n]),
    );

    // Children of a deleted group survive (un-parented to absolute
    // coords) unless they're selected too.
    const nextNodes = nodes
      .filter((n) => !removedNodeIds.has(n.id))
      .map((n) => {
        const group = n.parentId ? removedGroups.get(n.parentId) : null;
        if (!group) return n;
        const { parentId, extent, ...rest } = n;
        return {
          ...rest,
          position: {
            x: n.position.x + group.position.x,
            y: n.position.y + group.position.y,
          },
        };
      });

    const nextEdges = edges.filter(
      (e) =>
        !removedEdgeIds.has(e.id) &&
        !removedNodeIds.has(e.source) &&
        !removedNodeIds.has(e.target),
    );

    set({ nodes: nextNodes, edges: nextEdges });
  },
});
