"use client";

import type { ReactNode } from "react";
import { Group, Keyboard, LayoutTemplate, Plus, StickyNote, Wand2 } from "lucide-react";
import { keyText } from "@/components/menu";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";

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
        className={`grid size-9 place-items-center rounded-[10px] transition-colors duration-150 [&_svg]:size-4.5 ${main ? "bg-primary text-primary-foreground group-hover/tool:opacity-90" : "group-hover/tool:bg-(--hover) group-aria-pressed/tool:bg-(--hover)"}`}>
        {children}
      </span>
      {label}
    </button>
  );
}

export function Rail() {
  const library = useTopologyStore((s) => s.library);
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const openPanel = useTopologyStore((s) => s.openPanel);
  const { addGroup, addNote, tidy } = useDiagram();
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
      <span className="mt-auto [@media(max-height:520px)]:hidden">
        <Tool label="Keys" title="Keyboard shortcuts (?)" onClick={() => openPanel("shortcuts")}>
          <Keyboard />
        </Tool>
      </span>
    </nav>
  );
}
