"use client";

import { useEffect, useRef } from "react";
import { useNodesInitialized, useViewport } from "@xyflow/react";
import { Maximize, ZoomIn } from "lucide-react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { READABLE } from "@/lib/fit-view";

// React Flow shows the whole design once it has measured the cards. Only after
// that can a phone go to where the traffic starts.
export function OpenSmall() {
  const measured = useNodesInitialized();
  const { openSmall } = useDiagram();
  const done = useRef(false);
  useEffect(() => {
    if (!measured || done.current) return;
    done.current = true;
    openSmall();
  }, [measured, openSmall]);
  return null;
}

// On a phone a design is either whole or large enough to read, so one button
// goes between the two. It is gone when everything can be read already.
export function ViewSwitch() {
  const { zoom } = useViewport();
  const { isWhole, showAll, showStart } = useDiagram();
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  const far = zoom < READABLE;
  // The open results cover the design, and on a low screen this button too.
  const covered = useTopologyStore((s) => s.running && s.showRun);
  if (empty || covered || (!far && isWhole())) return null;
  return (
    <button
      type="button"
      onClick={far ? showStart : showAll}
      className="panel press absolute right-3 bottom-[calc(var(--player,3.75rem)+1.5rem)] z-10 flex h-10 items-center gap-2 pr-3.5 pl-3 text-sm font-medium sm:hidden">
      {far ? <ZoomIn className="size-4" /> : <Maximize className="size-4" />}
      {far ? "Zoom in" : "See all"}
    </button>
  );
}
