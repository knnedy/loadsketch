"use client";

import type { ReactNode } from "react";
import {
  AlignStartVertical,
  Group,
  LayoutTemplate,
  Plus,
  Redo2,
  Search,
  StickyNote,
  Undo2,
} from "lucide-react";
import { keyText } from "@/components/menu";
import { useDiagram } from "@/features/diagram/diagram-actions";
import {
  useTopologyStore,
  useTopologyTemporalStore,
} from "@/features/diagram/store/topology-provider";

// The word is beside the icon when there is room. The bubble then says what
// it does, and otherwise what it is called.
function Tool({
  label,
  hint,
  keys,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  hint?: string;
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
      className={`group/tool press relative flex h-9 min-w-9 shrink-0 items-center justify-center gap-2 rounded-lg text-[13px] font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground disabled:pointer-events-none disabled:opacity-35 aria-pressed:bg-(--hover) aria-pressed:text-foreground ${hint ? "min-[1180px]:px-2.5" : ""} [&_svg]:size-4.5`}>
      {children}
      {hint && <span className="max-[1179px]:hidden">{label}</span>}
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-full left-1/2 mb-3 -translate-x-1/2 rounded-md bg-foreground px-2 py-1 text-xs font-medium whitespace-nowrap text-background opacity-0 transition-opacity duration-100 group-hover/tool:opacity-100 group-hover/tool:delay-300 group-focus-visible/tool:opacity-100 group-aria-pressed/tool:hidden">
        {hint ? (
          <>
            <span className="min-[1180px]:hidden">{label}</span>
            <span className="max-[1179px]:hidden">{hint}</span>
          </>
        ) : (
          label
        )}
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
  const openPanel = useTopologyStore((s) => s.openPanel);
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
      className="panel absolute bottom-4 left-1/2 z-20 flex w-max -translate-x-1/2 items-center gap-0.5 p-1.5">
      <button
        type="button"
        aria-pressed={library?.tab === "components"}
        title={`Add a component (${keyText("mod", "K")})`}
        onClick={() => show("components")}
        className="press flex h-9 shrink-0 items-center gap-2 rounded-lg bg-primary/12 pr-3.5 pl-2.5 text-[13px] font-semibold whitespace-nowrap text-primary hover:bg-primary/20 aria-pressed:bg-primary/20">
        <Plus className="size-4.5" />
        <span>
          Add<span className="max-md:hidden"> component</span>
        </span>
      </button>
      <Line />
      <Tool label="Templates" hint="Start from a finished design" pressed={library?.tab === "templates"} onClick={() => show("templates")}>
        <LayoutTemplate />
      </Tool>
      <Tool label="Group" hint="A box around what belongs together" keys={keyText("mod", "G")} onClick={addGroup}>
        <Group />
      </Tool>
      <Tool label="Note" hint="Write something beside your design" onClick={() => addNote()}>
        <StickyNote />
      </Tool>
      <Tool label="Tidy up" hint="Line everything up neatly" disabled={empty} onClick={tidy}>
        <AlignStartVertical />
      </Tool>
      <Line />
      {/* On a phone it is in the project menu. */}
      <span className="max-sm:hidden">
        <Tool label="Find in the diagram" keys="/" disabled={empty} onClick={() => openPanel("search")}>
          <Search />
        </Tool>
      </span>
      <Tool label="Undo" keys={keyText("mod", "Z")} disabled={!canUndo} onClick={undo}>
        <Undo2 />
      </Tool>
      <Tool label="Redo" keys={keyText("mod", "Shift", "Z")} disabled={!canRedo} onClick={redo}>
        <Redo2 />
      </Tool>
    </nav>
  );
}
