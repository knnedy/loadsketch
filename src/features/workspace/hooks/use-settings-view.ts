"use client";

import { useEffect } from "react";
import { useReactFlow, type Viewport } from "@xyflow/react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";

// The settings may cover what was just selected. The view moves aside to show
// it, and back when they close, unless someone moved it in between.
export function useSettingsView(open: boolean) {
  const { reveal } = useDiagram();
  const store = useTopologyStoreApi();
  const { getViewport, setViewport } = useReactFlow();
  useEffect(() => {
    if (!open) return;
    const before = getViewport();
    let after: Viewport | null = null;
    const settle = setTimeout(() => {
      const { nodes, edges } = store.getState();
      const [node, more] = nodes.filter((n) => n.selected);
      const link = edges.find((edge) => edge.selected);
      if (node && !more && !node.dragging) reveal(node.id, true);
      else if (!node && link) reveal(link.target, true);
    }, 60);
    const settled = setTimeout(() => {
      after = getViewport();
    }, 450);
    return () => {
      clearTimeout(settle);
      clearTimeout(settled);
      const now = getViewport();
      if (after && after.x === now.x && after.y === now.y && after.zoom === now.zoom) {
        setViewport(before, { duration: 200 });
      }
    };
  }, [open, reveal, store, getViewport, setViewport]);
}
