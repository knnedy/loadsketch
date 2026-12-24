"use client";

import { useReactFlow, useViewport } from "@xyflow/react";
import { Maximize, Minus, Plus, Wand2 } from "lucide-react";
import { useWorkspace } from "../use-workspace";

const button =
  "press grid h-7 min-w-7 place-items-center rounded-md text-muted-foreground hover:bg-(--hover) hover:text-foreground [&_svg]:size-4";

export function ZoomBar() {
  const { zoomIn, zoomOut, zoomTo } = useReactFlow();
  const { zoom } = useViewport();
  const { showAll, tidy } = useWorkspace();
  return (
    <div className="bar absolute right-3 bottom-3 z-10 flex items-center p-1 text-xs max-sm:hidden">
      <button type="button" aria-label="Tidy up" title="Line everything up" onClick={tidy} className={button}>
        <Wand2 />
      </button>
      <span aria-hidden className="mx-1 h-4 w-px bg-border" />
      <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => zoomOut()} className={button}>
        <Minus />
      </button>
      <button type="button" title="Zoom to 100%" onClick={() => zoomTo(1, { duration: 200 })} className={`${button} w-11 font-medium`}>
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => zoomIn()} className={button}>
        <Plus />
      </button>
      <button type="button" aria-label="Show everything" title="Show everything" onClick={showAll} className={button}>
        <Maximize />
      </button>
    </div>
  );
}
