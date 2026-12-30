"use client";

import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { designTested, type Testing } from "@/lib/topology/designs";
import { useRun, useRunApi } from "./run-provider";

// The designs on the canvas, when there is more than one, and which is tested.
export function useDesigns() {
  const designs = useRun((s) => s.designs);
  const chosen = useRun((s) => s.design);
  const run = useRunApi();
  const topology = useTopologyStoreApi();
  const { select, showTested } = useDiagram();
  const test = (design: Testing) => {
    select([]);
    run.getState().chooseDesign(design);
    showTested();
  };
  return {
    designs,
    tested: designTested(designs, chosen),
    test,
    // A click on something the run leaves alone.
    testDesignOf: (id: string) => {
      if (!topology.getState().aside.has(id)) return;
      const design = run.getState().designs.find(({ ids }) => ids.has(id));
      if (design) test(design.mark);
    },
  };
}
