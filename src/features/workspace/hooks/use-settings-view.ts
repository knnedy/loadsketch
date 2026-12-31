"use client";

import { useEffect, useRef } from "react";
import { useReactFlow, type Viewport } from "@xyflow/react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import {
  useTopologyStore,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";

const same = (a: Viewport, b: Viewport) =>
  a.x === b.x && a.y === b.y && a.zoom === b.zoom;

// How much of the canvas the settings cover from below, on a narrow window.
const covered = () =>
  matchMedia("(max-width: 1023px)").matches
    ? (document.querySelector<HTMLElement>(".side-panel")?.offsetHeight ?? 0) + 8
    : 0;

// The settings may cover what was just selected. The view moves aside to show
// it, or in a run to fit everything, and back when they close, unless someone
// moved it in between.
export function useSettingsView(open: boolean) {
  const { reveal, revealAbove, fitBetween, fitAgain } = useDiagram();
  const store = useTopologyStoreApi();
  const { getViewport, setViewport } = useReactFlow();
  const after = useRef<Viewport | null>(null);
  // Above a sheet there is only room for what is selected now.
  const chosen = useTopologyStore((s) =>
    [...s.nodes, ...s.edges].filter((item) => item.selected).map(({ id }) => id).join(),
  );

  useEffect(() => {
    if (!open) return;
    const before = getViewport();
    let started = false;
    after.current = null;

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
      if (covered()) return;
      await makeRoom();
      after.current = getViewport();
    }, 60);

    return () => {
      clearTimeout(settle);
      if (!started) return;
      if (fitAgain()) return;
      // Closed on the way there, or while nobody had moved it since.
      if (!after.current || same(after.current, getViewport())) {
        setViewport(before, { duration: 200 });
      }
    };
  }, [open, reveal, fitBetween, fitAgain, store, getViewport, setViewport]);

  useEffect(() => {
    if (!open || !chosen) return;
    const settle = setTimeout(async () => {
      const height = covered();
      if (!height) return;
      // Open results would lie over what is left.
      store.getState().setShowRun(false);
      after.current = null;
      await revealAbove(height);
      after.current = getViewport();
    }, 70);
    return () => clearTimeout(settle);
  }, [open, chosen, revealAbove, store, getViewport]);
}
