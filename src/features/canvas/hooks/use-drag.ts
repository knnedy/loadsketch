"use client";

import { useRef } from "react";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { HISTORY_LIMIT } from "@/features/diagram/store/topology-store";
import { boxOf, contains, isGroup } from "@/lib/topology/placement";
import type { AppNode } from "@/lib/topology/types";

// A drag is one step to undo, and drops what was dragged into the group under
// its centre, or out of the one it left.
export function useDrag() {
  const store = useTopologyStoreApi();
  const before = useRef<AppNode[] | null>(null);

  const start = () => {
    if (before.current) return;
    before.current = store.getState().nodes;
    store.temporal.getState().pause();
  };

  const stop = (dragged: AppNode[]) => {
    const from = before.current;
    before.current = null;
    if (!from) return;
    const moving = new Set(dragged.map((node) => node.id));
    for (const { id } of dragged) {
      const { nodes, reparentNode } = store.getState();
      const node = nodes.find((item) => item.id === id);
      // Something moving along with its group stays in it.
      if (!node || isGroup(node) || moving.has(node.parentId ?? "")) continue;
      const box = boxOf(node, nodes);
      const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      const group = nodes.find(
        (item) => isGroup(item) && contains(boxOf(item, nodes), centre),
      );
      if (group?.id !== node.parentId) reparentNode(id, group?.id ?? null, box);
    }

    store.temporal.getState().resume();
    const { nodes, edges } = store.getState();
    const where = (all: AppNode[]) =>
      JSON.stringify(all.map((n) => [n.id, n.position, n.parentId]));
    if (where(from) === where(nodes)) return;
    store.temporal.setState((state) => ({
      pastStates: [...state.pastStates, { nodes: from, edges }].slice(
        -HISTORY_LIMIT,
      ),
      futureStates: [],
    }));
  };

  return { start, stop };
}
