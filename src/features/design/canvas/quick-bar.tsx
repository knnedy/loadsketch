"use client";

import type { ReactNode } from "react";
import { NodeToolbar, Position } from "@xyflow/react";
import { Copy, Group, Power, PowerOff, Trash2 } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { isArea, isNote, isPart, lookOf } from "@/lib/topology/kinds";
import { useWorkspace } from "../use-workspace";
import { Colours } from "./colours";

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
  const workspace = useWorkspace();
  const { outages, writing, duplicate, remove, takeDown, bringBack, addGroup } = workspace;
  if (writing || !selected.length || selected.some((node) => node.dragging)) return null;

  const [node] = selected;
  const several = selected.length > 1;
  const canGroup = several && selected.every((item) => !isArea(item));
  const down = outages.some((outage) => outage.id === node.id);
  const breakable = !several && isPart(node) && lookOf(node.data).preset !== "client";
  const colour = !several && !isPart(node) ? (node.data as { color: string }).color : null;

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
        {selected.some((item) => !isArea(item)) && (
          <Action label="Duplicate" onClick={duplicate}>
            <Copy />
          </Action>
        )}
        <Action label="Remove" onClick={remove}>
          <Trash2 />
        </Action>
      </div>
    </NodeToolbar>
  );
}
