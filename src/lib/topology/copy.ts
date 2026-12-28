import { boxOf, isGroup } from "./placement";
import type { AppEdge, AppNode, TopologyNodeData } from "./types";

interface Part {
  nodes: AppNode[];
  edges: AppEdge[];
}

// These, with what is inside the groups among them and the links between them.
export function partOf(nodes: AppNode[], edges: AppEdge[], ids: Iterable<string>): Part {
  const wanted = new Set(ids);
  const taken = nodes.filter((node) => wanted.has(node.id) || wanted.has(node.parentId ?? ""));
  const inside = new Set(taken.map((node) => node.id));
  return {
    nodes: taken,
    edges: edges.filter((edge) => inside.has(edge.source) && inside.has(edge.target)),
  };
}

// The same part as a design of its own, where a group left behind counts for nothing.
export function onItsOwn({ nodes, edges }: Part, all: AppNode[]): Part {
  const inside = new Set(nodes.map((node) => node.id));
  return {
    edges,
    nodes: nodes.map((node) => {
      if (!node.parentId || inside.has(node.parentId)) return node;
      const { parentId, extent, ...rest } = node;
      const { x, y } = boxOf(node, all);
      return { ...rest, position: { x, y } };
    }),
  };
}

export type NextNumber = (kind: "node" | "group" | "note") => number;

// Fresh ids, so nothing is confused with what it was copied from.
export function renumbered({ nodes, edges }: Part, next: NextNumber): Part & { ids: Map<string, string> } {
  const ids = new Map(
    nodes.map((node) => {
      if (isGroup(node)) return [node.id, `group-${next("group")}`];
      if (node.type === "note") return [node.id, `note-${next("note")}`];
      return [node.id, `${(node.data as TopologyNodeData).componentId}-${next("node")}`];
    }),
  );
  return {
    ids,
    nodes: nodes.map((node) => ({
      ...node,
      id: ids.get(node.id)!,
      ...(node.parentId && { parentId: ids.get(node.parentId) ?? node.parentId }),
    })),
    edges: edges.flatMap((edge) => {
      const source = ids.get(edge.source);
      const target = ids.get(edge.target);
      if (!source || !target) return [];
      const id = `edge-${source}-${target}-${Date.now()}-${Math.random()}`;
      return [{ ...edge, id, source, target }];
    }),
  };
}
