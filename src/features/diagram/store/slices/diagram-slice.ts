import type { StateCreator } from "zustand";
import type { AppEdge, AppNode } from "@/lib/topology/types";
import { buildTemplate } from "@/lib/catalog/templates";
import { withoutTries } from "@/lib/catalog/tries";
import { partOf, renumbered } from "@/lib/topology/copy";
import { apart } from "@/lib/topology/designs";
import { CARD } from "@/lib/topology/kinds";
import { boxOf, growGroup, intoGroups, type Point } from "@/lib/topology/placement";
import { tidyLayout } from "@/lib/topology/tidy/layout";
import type { IdCounters } from "../id-counters";
import type { DiagramSlice, TopologyState } from "../types";

const GAP = 96;

const moved = ({ x, y }: Point, by: Point) => ({ x: x + by.x, y: y + by.y });

const widthOf = (node: AppNode) =>
  node.measured?.width ??
  node.width ??
  (typeof node.style?.width === "number" ? node.style.width : CARD.width);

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
    insertTopology: (incomingNodes, incomingEdges, at) => {
      const { nodes, edges } = get();
      if (incomingNodes.length === 0) return [];
      const anchor = at ?? freeSpot(nodes);
      const origin = topLeft(incomingNodes);
      const by = { x: anchor.x - origin.x, y: anchor.y - origin.y };
      const made = renumbered({ nodes: incomingNodes, edges: incomingEdges }, counters.next);
      const placed = made.nodes.map((node) =>
        node.parentId ? node : { ...node, position: moved(node.position, by) },
      );
      const { there, coming } = apart({ nodes, edges }, { nodes: placed, edges: made.edges });
      const all = [...there, ...(nodes.length ? coming.map(withoutTries) : coming)];
      const ids = placed.map((node) => node.id);
      set({
        nodes: at ? intoGroups(all, new Set(ids)) : all,
        edges: [...edges, ...made.edges],
      });
      return ids;
    },
    copyNodes: (ids, by) => {
      const { nodes, edges } = get();
      const wanted = new Set(ids);
      const made = renumbered(partOf(nodes, edges, wanted), counters.next);
      if (!made.nodes.length) return made.ids;
      const copied = new Set(made.ids.values());
      const copies = made.nodes.map((node) => ({
        ...withoutTries(node),
        selected: false,
        // What is in a copied group moves with it.
        position: copied.has(node.parentId ?? "") ? node.position : moved(node.position, by),
      }));
      const { there, coming } = apart({ nodes, edges }, { nodes: copies, edges: made.edges });
      set({ nodes: [...there, ...coming], edges: [...edges, ...made.edges] });
      return made.ids;
    },
    moveNodes: (places) => {
      const { nodes } = get();
      const next = nodes.map((node) => {
        const to = places.get(node.id);
        const now = boxOf(node, nodes);
        if (!to || (to.x === now.x && to.y === now.y)) return node;
        const by = { x: to.x - now.x, y: to.y - now.y };
        return { ...node, position: moved(node.position, by) };
      });
      if (next.every((node, i) => node === nodes[i])) return;
      // What is all in one group stays there, and the group makes room for it.
      const homes = new Set(nodes.filter((node) => places.has(node.id)).map((node) => node.parentId));
      const [home] = homes;
      const together = homes.size === 1 && home;
      set({ nodes: together ? growGroup(next, home) : intoGroups(next, new Set(places.keys())) });
    },
    insertTemplate: (template, instead) => {
      if (instead) {
        const { nodes, edges } = buildTemplate(template, counters.next, { x: 0, y: 0 });
        set({ nodes: nodes as AppNode[], edges: edges as AppEdge[] });
        return;
      }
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

      const { nodes, edges } = get();
      const added = built.edges as AppEdge[];
      const { there, coming } = apart({ nodes, edges }, { nodes: placed, edges: added });
      set({ nodes: [...there, ...coming], edges: [...edges, ...added] });
    },
    tidyLayout: () => set({ nodes: tidyLayout(get().nodes, get().edges) }),
    replaceTopology: (nodes, edges) => {
      counters.raiseFloor(nodes);
      set({ nodes, edges });
    },
  });
