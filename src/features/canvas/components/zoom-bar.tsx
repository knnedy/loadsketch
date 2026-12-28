"use client";

import { useReactFlow, useViewport } from "@xyflow/react";
import { Maximize, Minus, Plus, Search } from "lucide-react";
import { keyText } from "@/components/menu";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";

const button =
  "press grid h-9 min-w-8 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground [&_svg]:size-4";

// For getting around the diagram. Where there are tools, finding is one of them.
export function ZoomBar() {
  const { zoomIn, zoomOut, zoomTo } = useReactFlow();
  const { zoom } = useViewport();
  const { showAll } = useDiagram();
  const openPanel = useTopologyStore((s) => s.openPanel);
  const readOnly = useTopologyStore((s) => s.readOnly);
  // Someone viewing a design has the buttons only.
  const hint = (...keys: string[]) => (readOnly ? "" : ` (${keyText(...keys)})`);
  return (
    <div className="panel absolute right-4 bottom-4 z-10 flex p-1.5 text-xs max-sm:hidden">
      {readOnly && (
        <>
          <button type="button" aria-label="Find" title="Find something in the diagram" onClick={() => openPanel("search")} className={button}>
            <Search />
          </button>
          <span aria-hidden className="mx-1 my-1.5 w-px bg-border" />
        </>
      )}
      <button type="button" aria-label="Zoom out" title={`Zoom out${hint("−")}`} onClick={() => zoomOut()} className={button}>
        <Minus />
      </button>
      <button type="button" title="Zoom to 100%" onClick={() => zoomTo(1, { duration: 200 })} className={`${button} w-12 max-lg:hidden`}>
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" aria-label="Zoom in" title={`Zoom in${hint("+")}`} onClick={() => zoomIn()} className={button}>
        <Plus />
      </button>
      <button type="button" aria-label="Show everything" title={`Show everything${hint("Shift", "1")}`} onClick={showAll} className={button}>
        <Maximize />
      </button>
    </div>
  );
}
