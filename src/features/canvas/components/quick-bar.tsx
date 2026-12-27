"use client";

import type { ReactNode } from "react";
import { NodeToolbar, Position } from "@xyflow/react";
import { Copy, Group, Power, PowerOff, Trash2 } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Colours } from "@/components/colours";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { isArea, isNote, isPart, lookOf } from "@/lib/topology/kinds";
import { useRun } from "@/features/run/run-provider";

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
      className="press grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground [&_svg]:size-4">
      {children}
    </button>
  );
}

// The few things people do most, next to what they selected.
export function QuickBar() {
  const selected = useTopologyStore(
    useShallow((s) => s.nodes.filter((node) => node.selected)),
  );
  const updateNoteColor = useTopologyStore((s) => s.updateNoteColor);
  const updateGroupColor = useTopologyStore((s) => s.updateGroupColor);
  const writing = useTopologyStore((s) => s.writing);
  const readOnly = useTopologyStore((s) => s.readOnly);
  const running = useTopologyStore((s) => s.running);
  const outages = useRun((s) => s.outages);
  const takeDown = useRun((s) => s.takeDown);
  const bringBack = useRun((s) => s.bringBack);
  const { duplicate, remove, addGroup } = useDiagram();
  if (writing || !selected.length || selected.some((node) => node.dragging)) return null;

  const [node] = selected;
  const several = selected.length > 1;
  const canGroup = !readOnly && several && selected.every((item) => !isArea(item));
  const down = outages.some((outage) => outage.id === node.id);
  const breakable = running && !several && isPart(node) && lookOf(node.data).preset !== "client";
  const colour = !readOnly && !several && !isPart(node) ? (node.data as { color: string }).color : null;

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
          <span className="px-2 text-[13px] text-muted-foreground">
            {selected.length} selected
          </span>
        )}
        {colour && (
          <Colours
            value={colour}
            onChange={(next) =>
              isNote(node)
                ? updateNoteColor(node.id, next)
                : updateGroupColor(node.id, next)
            }
          />
        )}
        {canGroup && (
          <button
            type="button"
            onClick={addGroup}
            className="press flex h-8 items-center gap-2 rounded-lg px-2.5 text-[13px] font-medium hover:bg-(--hover)">
            <Group className="size-4" />
            Group
          </button>
        )}
        {breakable &&
          (down ? (
            <Action label="Bring it back" onClick={() => bringBack(node.id)}>
              <Power />
            </Action>
          ) : (
            <Action label="Take it down for a minute" onClick={() => takeDown(node.id)}>
              <PowerOff />
            </Action>
          ))}
        {!readOnly && selected.some((item) => !isArea(item)) && (
          <Action label="Duplicate" onClick={duplicate}>
            <Copy />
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
