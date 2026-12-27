"use client";

import type { ReactNode } from "react";
import { Group, LayoutTemplate, Plus, Redo2, StickyNote, Undo2, Wand2 } from "lucide-react";
import { keyText } from "@/components/menu";
import { useDiagram } from "@/features/diagram/diagram-actions";
import {
  useTopologyStore,
  useTopologyTemporalStore,
} from "@/features/diagram/store/topology-provider";

function Tool({
  label,
  title = label,
  pressed,
  main = false,
  onClick,
  children,
}: {
  label: string;
  title?: string;
  pressed?: boolean;
  main?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={pressed}
      onClick={onClick}
      className="group/tool press flex w-14 flex-col items-center gap-1 rounded-lg py-1 text-[11px] leading-4 font-medium text-muted-foreground hover:text-foreground aria-pressed:text-foreground">
      <span
        className={`grid size-9 place-items-center rounded-[10px] transition-colors duration-150 [&_svg]:size-4.5 ${main ? "bg-primary/12 text-primary group-hover/tool:bg-primary/20" : "group-hover/tool:bg-(--hover) group-aria-pressed/tool:bg-(--hover)"}`}>
        {children}
      </span>
      {label}
    </button>
  );
}

const step =
  "press grid size-7.5 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4";

export function Rail() {
  const library = useTopologyStore((s) => s.library);
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const canUndo = useTopologyTemporalStore((s) => s.pastStates.length > 0);
  const canRedo = useTopologyTemporalStore((s) => s.futureStates.length > 0);
  const { addGroup, addNote, tidy, undo, redo } = useDiagram();
  const show = (tab: "components" | "templates") =>
    openLibrary(library?.tab === tab ? null : { tab });
  return (
    <nav aria-label="Tools" className="flex w-16 shrink-0 flex-col items-center gap-1.5 border-r pt-3 pb-2 max-sm:hidden">
      <Tool main label="Add" title={`Add a component (${keyText("mod", "K")})`} pressed={library?.tab === "components"} onClick={() => show("components")}>
        <Plus />
      </Tool>
      <Tool label="Templates" pressed={library?.tab === "templates"} onClick={() => show("templates")}>
        <LayoutTemplate />
      </Tool>
      <span aria-hidden className="my-1 h-px w-8 bg-border" />
      <Tool label="Group" title={`Group what is selected, or add an empty group (${keyText("mod", "G")})`} onClick={addGroup}>
        <Group />
      </Tool>
      <Tool label="Note" title="Add a note" onClick={() => addNote()}>
        <StickyNote />
      </Tool>
      <Tool label="Tidy" title="Line everything up" onClick={tidy}>
        <Wand2 />
      </Tool>
      <div className="mt-auto flex">
        <button type="button" aria-label="Undo" title={`Undo (${keyText("mod", "Z")})`} disabled={!canUndo} onClick={undo} className={step}>
          <Undo2 />
        </button>
        <button type="button" aria-label="Redo" title={`Redo (${keyText("mod", "Shift", "Z")})`} disabled={!canRedo} onClick={redo} className={step}>
          <Redo2 />
        </button>
      </div>
    </nav>
  );
}
