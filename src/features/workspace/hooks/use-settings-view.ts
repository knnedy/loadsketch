"use client";

import { useEffect } from "react";
import { useReactFlow, type Viewport } from "@xyflow/react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";

const same = (a: Viewport, b: Viewport) =>
  a.x === b.x && a.y === b.y && a.zoom === b.zoom;

// The settings may cover what was just selected. The view moves aside to show
// it, or in a run to fit everything, and back when they close, unless someone
// moved it in between.
export function useSettingsView(open: boolean) {
  const { reveal, fitBetween, fitAgain } = useDiagram();
  const store = useTopologyStoreApi();
  const { getViewport, setViewport } = useReactFlow();
  useEffect(() => {
    if (!open) return;
    const before = getViewport();
    let started = false;
    let after: Viewport | null = null;

    const makeRoom = () => {
      const fits = fitBetween();
      if (fits) return fits;
      const { nodes, edges } = store.getState();
      const [node, more] = nodes.filter((n) => n.selected);
      const link = edges.find((edge) => edge.selected);
      if (node && !more && !node.dragging) return reveal(node.id, true);
      if (!node && link) return reveal(link.target, true);
    };
    const settle = setTimeout(async () => {
      started = true;
      await makeRoom();
      after = getViewport();
    }, 60);

    return () => {
      clearTimeout(settle);
      if (!started) return;
      // Closed on the way there, or while nobody had moved it since.
      if (!after || same(after, getViewport())) setViewport(before, { duration: 200 });
      else fitAgain();
    };
  }, [open, reveal, fitBetween, fitAgain, store, getViewport, setViewport]);
}
