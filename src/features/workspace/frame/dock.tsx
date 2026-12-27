"use client";

import type { ReactNode } from "react";
import {
  Group,
  LayoutTemplate,
  Plus,
  Redo2,
  StickyNote,
  Undo2,
  Wand2,
} from "lucide-react";
import { keyText } from "@/components/menu";
import { useDiagram } from "@/features/diagram/diagram-actions";
import {
  useTopologyStore,
  useTopologyTemporalStore,
} from "@/features/diagram/store/topology-provider";

function Tool({
  label,
  keys,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  keys?: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className="group/tool press relative grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground disabled:pointer-events-none disabled:opacity-35 aria-pressed:bg-(--hover) aria-pressed:text-foreground [&_svg]:size-4.5">
      {children}
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-full left-1/2 mb-3 -translate-x-1/2 rounded-md bg-foreground px-2 py-1 text-xs font-medium whitespace-nowrap text-background opacity-0 transition-opacity duration-100 group-hover/tool:opacity-100 group-hover/tool:delay-300 group-focus-visible/tool:opacity-100 group-aria-pressed/tool:hidden">
        {label}
        {keys && <span className="ml-1.5 opacity-60">{keys}</span>}
      </span>
    </button>
  );
}

const Line = () => <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />;

// Everything you design with, in one bar. While running, the player is here.
export function Dock() {
  const running = useTopologyStore((s) => s.running);
  const library = useTopologyStore((s) => s.library);
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  const canUndo = useTopologyTemporalStore((s) => s.pastStates.length > 0);
  const canRedo = useTopologyTemporalStore((s) => s.futureStates.length > 0);
  const { addGroup, addNote, tidy, undo, redo } = useDiagram();
  if (running) return null;
  const show = (tab: "components" | "templates") =>
    openLibrary(library?.tab === tab ? null : { tab });
  return (
    <nav
      data-dock
      aria-label="Tools"
      className="panel absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 p-1.5">
      <button
        type="button"
        aria-pressed={library?.tab === "components"}
        title={`Add a component (${keyText("mod", "K")})`}
        onClick={() => show("components")}
        className="press flex h-9 shrink-0 items-center gap-2 rounded-lg bg-primary/12 pr-3.5 pl-2.5 text-[13px] font-semibold whitespace-nowrap text-primary hover:bg-primary/20 aria-pressed:bg-primary/20">
        <Plus className="size-4.5" />
        <span>
          Add<span className="max-sm:hidden"> component</span>
        </span>
      </button>
      <Line />
      <Tool label="Templates" pressed={library?.tab === "templates"} onClick={() => show("templates")}>
        <LayoutTemplate />
      </Tool>
      <Tool label="Group" keys={keyText("mod", "G")} onClick={addGroup}>
        <Group />
      </Tool>
      <Tool label="Note" onClick={() => addNote()}>
        <StickyNote />
      </Tool>
      <Tool label="Tidy up" disabled={empty} onClick={tidy}>
        <Wand2 />
      </Tool>
      <Line />
      <Tool label="Undo" keys={keyText("mod", "Z")} disabled={!canUndo} onClick={undo}>
        <Undo2 />
      </Tool>
      <Tool label="Redo" keys={keyText("mod", "Shift", "Z")} disabled={!canRedo} onClick={redo}>
        <Redo2 />
      </Tool>
    </nav>
  );
}
