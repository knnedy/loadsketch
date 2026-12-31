"use client";

import { useState, type ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { NodeToolbar, Position } from "@xyflow/react";
import { AlignCenterHorizontal, AlignCenterVertical, AlignHorizontalSpaceAround, AlignVerticalSpaceAround, ChevronDown, CopyPlus, Group, Trash2, Unplug } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { popup, row } from "@/components/menu";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { Arrangement } from "@/lib/topology/arrange";
import { isArea, isNote, isPart, lookOf } from "@/lib/topology/kinds";
import { ChoiceList } from "@/features/run/components/choice-list";
import { useBreak } from "@/features/run/use-break";
import { ColourPicker } from "./colour-picker";

function Action({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="press grid size-8 place-items-center max-sm:size-10 rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground [&_svg]:size-4">
      {children}
    </button>
  );
}

const ways: Record<Arrangement, { name: string; icon: ReactNode }> = {
  row: { name: "Line up in a row", icon: <AlignCenterHorizontal /> },
  column: { name: "Line up in a column", icon: <AlignCenterVertical /> },
  across: { name: "Space evenly across", icon: <AlignHorizontalSpaceAround /> },
  down: { name: "Space evenly down", icon: <AlignVerticalSpaceAround /> },
};

const word =
  "press flex h-8 items-center gap-2 rounded-lg px-2.5 text-sm font-medium hover:bg-(--hover) data-popup-open:bg-(--track)";

// Offers spacing only where there is something to even out. It is no Menu, because
// inside the canvas's own menu that would take itself for a part of it.
function Arrange() {
  const { arrange, arrangements } = useDiagram();
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={word}>
        <AlignCenterHorizontal className="size-4" />
        Arrange
        <ChevronDown className="-ml-1 size-3.5 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="start" sideOffset={8} collisionPadding={8} className="z-50 outline-none">
          <Popover.Popup className={popup}>
            <Popover.Title className="sr-only">Arrange what is selected</Popover.Title>
            {arrangements().map((how) => (
              <button
                key={how}
                type="button"
                onClick={() => {
                  arrange(how);
                  setOpen(false);
                }}
                className={`${row} w-full hover:bg-(--hover) focus-visible:bg-(--hover)`}>
                <span className="text-muted-foreground">{ways[how].icon}</span>
                {ways[how].name}
              </button>
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

// Breaking things is what a run is for, so it is a word and not a sign.
function Break({ id }: { id: string }) {
  const { ways, mend } = useBreak(id);
  const [open, setOpen] = useState(false);
  if (mend) {
    return (
      <button type="button" onClick={mend.run} className={`${word} [&_svg]:size-4`}>
        {mend.icon}
        {mend.label}
      </button>
    );
  }
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={word}>
        <Unplug className="size-4" />
        Break it
        <ChevronDown className="-ml-1 size-3.5 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="start" sideOffset={8} collisionPadding={8} className="z-50 outline-none">
          <Popover.Popup className={popup}>
            <Popover.Title className="px-2.5 pt-1.5 pb-1 text-xs text-muted-foreground">For a minute, from now</Popover.Title>
            <ChoiceList choices={ways} onDone={() => setOpen(false)} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

// The few things people do most, next to what they selected.
export function QuickBar() {
  const selected = useTopologyStore(
    useShallow((s) => s.nodes.filter((node) => node.selected)),
  );
  const writing = useTopologyStore((s) => s.writing);
  const readOnly = useTopologyStore((s) => s.readOnly);
  const running = useTopologyStore((s) => s.running);
  const { duplicate, remove, addGroup } = useDiagram();
  if (writing || !selected.length || selected.some((node) => node.dragging)) return null;

  const [node] = selected;
  const several = selected.length > 1;
  const canGroup = !readOnly && several && selected.every((item) => !isArea(item));
  const breakable = running && !several && isPart(node) && lookOf(node.data).preset !== "client";
  const coloured = !readOnly && !several && !isPart(node);

  // The captions of a run appear in the same place, and matter more then.
  const quietGroup = running && !several && isArea(node);

  if ((readOnly && !breakable) || quietGroup) return null;
  return (
    <NodeToolbar
      nodeId={selected.map((item) => item.id)}
      isVisible
      // A group lies under the cards, and its bar must not.
      style={{ zIndex: 1000 }}
      position={Position.Top}
      offset={10}>
      <div className="panel flex items-center p-1">
        {several && (
          <span className="px-2 text-sm whitespace-nowrap max-sm:hidden text-muted-foreground">
            {selected.length} selected
          </span>
        )}
        {coloured && <ColourPicker id={node.id} look={isNote(node) ? "note" : "group"} />}
        {canGroup && (
          <button
            type="button"
            onClick={addGroup}
            className={word}>
            <Group className="size-4" />
            Group
          </button>
        )}
        {!readOnly && several && <Arrange />}
        {breakable && <Break key={node.id} id={node.id} />}
        {!readOnly && (
          <Action label="Duplicate" onClick={duplicate}>
            <CopyPlus />
          </Action>
        )}
        {!readOnly && (
          <Action label="Remove" onClick={remove}>
            <Trash2 />
          </Action>
        )}
      </div>
    </NodeToolbar>
  );
}
