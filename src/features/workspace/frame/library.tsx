"use client";

import { useEffect, useRef, useState } from "react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { TemplateSummary } from "../actions/template-actions";
import { ComponentPicker } from "./component-picker";
import { TemplatePicker } from "./template-picker";

// Opens above the bar with what can be added: components or templates.
export function Library({ userTemplates }: { userTemplates?: TemplateSummary[] }) {
  const library = useTopologyStore((s) => s.library);
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const box = useRef<HTMLElement>(null);
  const [dragging, setDragging] = useState(false);
  const open = library !== null;
  useEffect(() => {
    if (!open) return;
    const press = ({ target }: PointerEvent) => {
      const inside = (target as Element).closest("[data-dock]");
      if (!inside && !box.current?.contains(target as Node)) openLibrary(null);
    };
    addEventListener("pointerdown", press, true);
    return () => removeEventListener("pointerdown", press, true);
  }, [open, openLibrary]);
  if (!library) return null;
  const { tab } = library;
  const close = () => openLibrary(null);
  return (
    <aside
      ref={box}
      // Out of the way while dragging. Removing it would end the drag.
      onDragStart={() => setTimeout(() => setDragging(true))}
      onDragEnd={() => setDragging(false)}
      aria-label={tab === "components" ? "Add a component" : "Templates"}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") close();
      }}
      className={`panel absolute bottom-20 left-1/2 z-30 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-col overflow-hidden text-sm ${tab === "components" ? "h-[min(560px,calc(100%-6rem))] w-180" : "h-[min(576px,calc(100%-6rem))] w-280"} ${dragging ? "invisible" : ""}`}>
      {tab === "components" ? (
        <ComponentPicker key={`${library.after}${library.at?.x}`} onClose={close} />
      ) : (
        <TemplatePicker userTemplates={userTemplates} onClose={close} />
      )}
    </aside>
  );
}
