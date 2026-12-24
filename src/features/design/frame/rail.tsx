"use client";

import type { ReactNode } from "react";
import { Group, LayoutTemplate, Plus, StickyNote } from "lucide-react";
import { useWorkspace } from "../use-workspace";

function Tool({
  label,
  title = label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  title?: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={pressed}
      onClick={onClick}
      className="press flex h-13 w-16 flex-col items-center justify-center gap-1 rounded-[10px] text-[11px] leading-3.5 font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground aria-pressed:bg-(--hover) aria-pressed:text-foreground [&_svg]:size-4.5 [&_svg]:text-foreground">
      {children}
      {label}
    </button>
  );
}

// Only what puts something on the canvas. The rest is in the top bar and by
// the zoom.
export function Rail() {
  const { library, openLibrary, addGroup, addNote } = useWorkspace();
  const show = (tab: "components" | "templates") =>
    openLibrary(library?.tab === tab ? null : { tab });
  return (
    <nav aria-label="Add to the canvas" className="bar absolute top-3 left-3 z-20 flex flex-col p-1 max-sm:hidden">
      <Tool label="Add" title="Add a component (Ctrl K)" pressed={library?.tab === "components"} onClick={() => show("components")}>
        <Plus />
      </Tool>
      <Tool label="Group" title="Group what is selected, or add an empty group (Ctrl G)" onClick={addGroup}>
        <Group />
      </Tool>
      <Tool label="Note" title="Add a note" onClick={() => addNote()}>
        <StickyNote />
      </Tool>
      <Tool label="Templates" pressed={library?.tab === "templates"} onClick={() => show("templates")}>
        <LayoutTemplate />
      </Tool>
    </nav>
  );
}
