import type { Node } from "@xyflow/react";
import type { StateCreator } from "zustand";
import { newEdge } from "@/lib/topology/connection";
import {
  boxOf,
  contains,
  freeSpot,
  isGroup,
  placeBefore,
  spotAfter,
  spotBefore,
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
      const { last } = get();
      // Choosing another one means that building goes on somewhere else.
      const other = [...changes].some((c) => c.type === "select" && c.selected && c.id !== last);
      set({ nodes: changes.applyTo(get().nodes), ...(last && other && { last: null }) });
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
      const before = nodes.find((node) => node.id === place.before);
      const at =
        place.at ??
        (after
          ? spotAfter(after, place.size, nodes)
          : before
            ? spotBefore(before, place.size, nodes)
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
      const linked = [
        ...edges,
        ...(after ? [newEdge({ source: after.id, target: id })] : []),
        ...(before ? [newEdge({ source: id, target: before.id })] : []),
      ];
      if (place.guessed) set({ nodes: [...nodes, placed] });
      set(place.guessed ? { edges: linked } : { nodes: [...nodes, placed], edges: linked });
      return id;
    },
    putBefore: (component, target, links, size, config) => {
      const id = `${component.id}-${counters.next("node")}`;
      const { nodes, edges } = get();
      const callers = edges.filter((edge) => links.includes(edge.id)).map((edge) => edge.source);
      const { nodes: around, at } = placeBefore(nodes, target, size, callers);
      const { parentId } = nodes.find((node) => node.id === target)!;
      const { id: componentId, label, category } = component;
      const placed: AppNode = {
        id,
        type: "component",
        position: at,
        data: applyConfig({ componentId, label, category }, config),
        ...(parentId && { parentId }),
      };
      set({
        nodes: [...around, placed],
        edges: [
          ...edges.map((edge) => (links.includes(edge.id) ? { ...edge, target: id } : edge)),
          newEdge({ source: id, target }),
        ],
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
    // Several at once, as a single undo step.
    updateNodeConfigs: (patches) =>
      set({
        nodes: get().nodes.map((node) => {
          const patch = patches.get(node.id);
          if (!patch || node.type !== "component") return node;
          return { ...node, data: applyConfig(node.data as TopologyNodeData, patch) } as AppNode;
        }),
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
