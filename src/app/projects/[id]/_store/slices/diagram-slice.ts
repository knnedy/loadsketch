import type { StateCreator } from "zustand";
import type { TopologyNodeData } from "@/lib/topology/types";
import { buildTemplate, type Template } from "@/lib/catalog/templates";
import { tidyLayout } from "@/lib/topology/layout";
import type { IdCounters } from "../id-counters";
import type { AppEdge, AppNode } from "@/lib/topology/types";
import type { TopologyState } from "../topology-store";
import { markersForDirection } from "@/lib/topology/markers";

export interface DiagramSlice {
  insertTemplate: (template: Template) => void;
  insertTopology: (nodes: AppNode[], edges: AppEdge[]) => void;
  tidyLayout: () => Promise<void>;
  replaceTopology: (nodes: AppNode[], edges: AppEdge[]) => void;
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

      const widthOf = (n: AppNode) =>
        n.measured?.width ??
        n.width ??
        (typeof n.style?.width === "number" ? n.style.width : 160);

      const existing = get().nodes.filter((n) => !n.parentId);
      const anchorX = existing.length
        ? Math.max(...existing.map((n) => n.position.x + widthOf(n))) + 96
        : 0;
      const anchorY = existing.length
        ? Math.min(...existing.map((n) => n.position.y))
        : 0;

      const topLevel = incomingNodes.filter((n) => !n.parentId);
      const originX = Math.min(...topLevel.map((n) => n.position.x));
      const originY = Math.min(...topLevel.map((n) => n.position.y));
      const dx = anchorX - originX;
      const dy = anchorY - originY;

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
      const built = buildTemplate(template, counters.next, { x: 900, y: 40 });

      set({
        nodes: [...get().nodes, ...(built.nodes as AppNode[])],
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
