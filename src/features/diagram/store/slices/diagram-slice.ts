import type { StateCreator } from "zustand";
import type { TopologyNodeData, AppEdge, AppNode } from "@/lib/topology/types";
import { buildTemplate } from "@/lib/catalog/templates";
import { tidyLayout } from "@/lib/topology/layout";
import type { IdCounters } from "../id-counters";
import { markersForDirection } from "@/lib/topology/markers";
import type { DiagramSlice, TopologyState } from "../types";

const GAP = 96;

const widthOf = (node: AppNode) =>
  node.measured?.width ??
  node.width ??
  (typeof node.style?.width === "number" ? node.style.width : 160);

// Children are positioned inside their group, so only top-level nodes count.
function topLeft(nodes: AppNode[]) {
  const top = nodes.filter((node) => !node.parentId);
  if (top.length === 0) return { x: 0, y: 0 };
  return {
    x: Math.min(...top.map((node) => node.position.x)),
    y: Math.min(...top.map((node) => node.position.y)),
  };
}

// To the right of everything on the canvas, level with its top.
function freeSpot(nodes: AppNode[]) {
  const top = nodes.filter((node) => !node.parentId);
  if (top.length === 0) return { x: 0, y: 0 };
  return {
    x: Math.max(...top.map((node) => node.position.x + widthOf(node))) + GAP,
    y: topLeft(nodes).y,
  };
}

export const createDiagramSlice =
  (
    counters: IdCounters,
  ): StateCreator<TopologyState, [["temporal", unknown]], [], DiagramSlice> =>
  (set, get) => ({
    // Adds a saved diagram next to what's already on the canvas, giving
    // every node and edge a fresh id so nothing can collide.
    insertTopology: (incomingNodes, incomingEdges) => {
      if (incomingNodes.length === 0) return;

      const anchor = freeSpot(get().nodes);
      const origin = topLeft(incomingNodes);
      const dx = anchor.x - origin.x;
      const dy = anchor.y - origin.y;

      const idMap = new Map<string, string>();
      const newNodes = incomingNodes.map((node) => {
        let id: string;
        if (node.type === "group-container") {
          id = `group-${counters.next("group")}`;
        } else if (node.type === "note") {
          id = `note-${counters.next("note")}`;
        } else {
          id = `${(node.data as TopologyNodeData).componentId}-${counters.next("node")}`;
        }
        idMap.set(node.id, id);

        // Children keep their position relative to their group.
        const { parentId, ...rest } = node;
        const next = {
          ...rest,
          id,
          position: parentId
            ? node.position
            : { x: node.position.x + dx, y: node.position.y + dy },
        } as AppNode;
        if (parentId) next.parentId = idMap.get(parentId);
        return next;
      });

      const newEdges = incomingEdges.flatMap((edge) => {
        const source = idMap.get(edge.source);
        const target = idMap.get(edge.target);
        if (!source || !target) return [];
        return [
          {
            ...edge,
            id: `edge-${source}-${target}-${Date.now()}-${Math.random()}`,
            source,
            target,
          },
        ];
      });

      set({
        nodes: [...get().nodes, ...newNodes],
        edges: [...get().edges, ...newEdges],
      });
    },
    insertTemplate: (template) => {
      const built = buildTemplate(template, counters.next, { x: 0, y: 0 });
      const incoming = built.nodes as AppNode[];
      const anchor = freeSpot(get().nodes);
      const origin = topLeft(incoming);
      const placed = incoming.map((node) =>
        node.parentId
          ? node
          : {
              ...node,
              position: {
                x: node.position.x + anchor.x - origin.x,
                y: node.position.y + anchor.y - origin.y,
              },
            },
      );

      set({
        nodes: [...get().nodes, ...placed],
        edges: [
          ...get().edges,
          ...built.edges.map(
            (edge) =>
              ({ ...edge, ...markersForDirection("forward") }) as AppEdge,
          ),
        ],
      });
    },
    tidyLayout: async () => {
      const result = await tidyLayout(get().nodes, get().edges);
      set({ nodes: result });
    },
    replaceTopology: (nodes, edges) => {
      counters.raiseFloor(nodes);
      set({
        nodes,
        edges,
        selectedNodeId: null,
        selectedEdgeId: null,
        inspected: null,
      });
    },
  });
