import type { Node } from "@xyflow/react";
import type { StateCreator } from "zustand";
import { newEdge } from "@/lib/topology/connection";
import {
  boxOf,
  contains,
  freeSpot,
  isGroup,
  spotAfter,
} from "@/lib/topology/placement";
import type { TopologyNodeData, AppNode } from "@/lib/topology/types";
import type { IdCounters } from "../id-counters";
import type {
  NodeConfigPatch,
  NodesSlice,
  TopologyState,
  TopologyTemporal,
} from "../types";

// An undefined value removes the key, so stored data keeps only the values
// a user changed and everything else comes from the component's preset.
function applyConfig(
  data: TopologyNodeData,
  patch: NodeConfigPatch,
): TopologyNodeData {
  const next: Record<string, unknown> = { ...data };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  return next as TopologyNodeData;
}

export const createNodesSlice =
  (
    initialNodes: AppNode[],
    counters: IdCounters,
  ): StateCreator<TopologyState, [["temporal", unknown]], [], NodesSlice> =>
  (set, get, api) => ({
    nodes: initialNodes,
    onNodesChange: (changes) => {
      const temporal = (api.temporal as TopologyTemporal).getState();
      // Pure selection or React-Flow-internal dimension reports carry
      // no meaningful diagram change — don't let them eat an undo step.
      const cosmeticOnly = [...changes].every(
        (c) => c.type === "select" || c.type === "dimensions",
      );
      const wasTracking = cosmeticOnly ? temporal.isTracking : false;
      if (cosmeticOnly && wasTracking) temporal.pause();
      set({ nodes: changes.applyTo(get().nodes) });
      if (cosmeticOnly && wasTracking) temporal.resume();
    },
    addComponent: (component, place) => {
      const n = counters.next("node");
      const id = `${component.id}-${n}`;
      const newNode: Node<TopologyNodeData> = {
        id,
        position: {
          x: 120 + ((n * 40) % 400),
          y: 320 + ((n * 60) % 200),
        },
        data: {
          componentId: component.id,
          label: component.label,
          category: component.category,
        },
        type: "component",
      };
      if (!place) {
        set({ nodes: [...get().nodes, newNode] });
        return id;
      }

      const { nodes, edges } = get();
      const after = nodes.find((node) => node.id === place.after);
      const at =
        place.at ??
        (after
          ? spotAfter(after, place.size, nodes)
          : freeSpot(
              { x: 0, y: 0 },
              place.size,
              nodes.map((node) => boxOf(node, nodes)),
            ));
      const group = nodes.find(
        (node) => isGroup(node) && contains(boxOf(node, nodes), at),
      );
      const placed: AppNode = {
        ...newNode,
        position: group
          ? { x: at.x - group.position.x, y: at.y - group.position.y }
          : at,
        ...(group && { parentId: group.id }),
      };
      set({
        nodes: [...nodes, placed],
        edges: after ? [...edges, newEdge({ source: after.id, target: id })] : edges,
      });
      return id;
    },
    updateNodeConfig: (id, patch) =>
      set({
        nodes: get().nodes.map((node) =>
          node.id === id && node.type === "component"
            ? ({
                ...node,
                data: applyConfig(node.data as TopologyNodeData, patch),
              } as AppNode)
            : node,
        ),
      }),
    // Bulk edits read React Flow's `selected` flags, like deleteSelection,
    // and write everything in one `set` so it is a single undo step.
    updateSelectedConfig: (patch, appliesTo) =>
      set({
        nodes: get().nodes.map((node) =>
          node.selected &&
          node.type === "component" &&
          (!appliesTo || appliesTo(node.data as TopologyNodeData))
            ? ({
                ...node,
                data: applyConfig(node.data as TopologyNodeData, patch),
              } as AppNode)
            : node,
        ),
      }),
    renameNode: (id, label) =>
      set({
        nodes: get().nodes.map((n) =>
          n.id === id ? ({ ...n, data: { ...n.data, label } } as typeof n) : n,
        ),
      }),
    duplicateNode: (id) => {
      const original = get().nodes.find((n) => n.id === id);
      if (!original || original.type === "group-container") return;

      let newId: string;
      if (original.type === "note") {
        newId = `note-${counters.next("note")}`;
      } else {
        newId = `${(original.data as TopologyNodeData).componentId}-${counters.next("node")}`;
      }

      const newNode = {
        ...original,
        id: newId,
        position: {
          x: original.position.x + 32,
          y: original.position.y + 32,
        },
        selected: false,
      } as AppNode;
      set({
        nodes: [...get().nodes, newNode],
        selectedNodeId: newId,
        inspected: { kind: "node", id: newId },
      });
    },
    deleteNode: (id) => {
      const node = get().nodes.find((n) => n.id === id);
      if (!node) return;
      if (node.type === "group-container") {
        const nodes = get()
          .nodes.filter((n) => n.id !== id)
          .map((n) =>
            n.parentId === id
              ? {
                  ...(() => {
                    const { parentId, extent, ...rest } = n as typeof n & {
                      parentId?: string;
                      extent?: string;
                    };
                    return rest;
                  })(),
                  position: {
                    x: n.position.x + node.position.x,
                    y: n.position.y + node.position.y,
                  },
                }
              : n,
          );
        set({
          nodes,
          selectedNodeId:
            get().selectedNodeId === id ? null : get().selectedNodeId,
          inspected: get().inspected?.id === id ? null : get().inspected,
        });
        return;
      }
      set({
        nodes: get().nodes.filter((n) => n.id !== id),
        edges: get().edges.filter((e) => e.source !== id && e.target !== id),
        selectedNodeId:
          get().selectedNodeId === id ? null : get().selectedNodeId,
        inspected: get().inspected?.id === id ? null : get().inspected,
      });
    },
    reparentNode: (nodeId, targetGroupId, positionAbsolute) => {
      const nodes = get().nodes;
      const targetGroup = targetGroupId
        ? nodes.find((n) => n.id === targetGroupId)
        : null;
      const updated = nodes.map((n) => {
        if (n.id !== nodeId) return n;
        // An extent would stop it from being dragged out of the group again.
        const { parentId, extent, ...rest } = n as typeof n & {
          parentId?: string;
          extent?: string;
        };
        if (!targetGroup) return { ...rest, position: positionAbsolute };
        return {
          ...rest,
          parentId: targetGroup.id,
          position: {
            x: positionAbsolute.x - targetGroup.position.x,
            y: positionAbsolute.y - targetGroup.position.y,
          },
        };
      });
      const sorted = [...updated].sort(
        (a, b) => (a.parentId ? 1 : 0) - (b.parentId ? 1 : 0),
      );
      set({ nodes: sorted });
    },
  });
