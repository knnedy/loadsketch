"use client";

import { useState } from "react";
import { NodeResizer, type Node, type NodeProps } from "@xyflow/react";
import { Check } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { groupColorPalette } from "@/lib/catalog/group-colors";
import { useTopologyStore } from "@/app/projects/[id]/_store/topology-provider";
import type { TopologyNoteData } from "@/lib/topology/types";
import { NoteEditor } from "./note-editor";

type NoteNodeType = Node<TopologyNoteData, "note">;

export function NoteNode({ id, data, selected }: NodeProps<NoteNodeType>) {
  const updateNoteText = useTopologyStore((s) => s.updateNoteText);
  const updateNoteColor = useTopologyStore((s) => s.updateNoteColor);
  const readOnly = useTopologyStore((s) => s.readOnly);
  const justAdded = useTopologyStore((s) => s.selectedNodeId === id);

  // A note that was just added is empty and selected, so it opens ready to
  // type. Notes loaded from a saved diagram never start in edit mode.
  const [editing, setEditing] = useState(
    () => !readOnly && data.text === "" && justAdded,
  );
  const editable = editing && !readOnly;
  const empty = data.text.trim() === "";

  return (
    <>
      <NodeResizer
        minWidth={180}
        minHeight={100}
        isVisible={selected && !readOnly}
        handleStyle={{ width: 8, height: 8, borderRadius: 2 }}
        lineStyle={{ borderColor: "var(--primary)" }}
      />
      <div
        onDoubleClick={() => {
          if (!readOnly) setEditing(true);
        }}
        className="group/note nopan relative flex h-full w-full flex-col overflow-hidden rounded-xl px-5 py-4 shadow-sm transition-shadow"
        style={{
          border: `1px solid color-mix(in oklch, ${data.color} 40%, transparent)`,
          borderLeft: `3px solid ${data.color}`,
          backgroundColor: `color-mix(in oklch, ${data.color} 6%, var(--card))`,
          boxShadow: editable
            ? "0 0 0 3px color-mix(in oklch, var(--primary) 45%, transparent)"
            : undefined,
        }}>
        {!readOnly && (
          <div
            className={`nodrag absolute top-3 right-3 z-10 transition-opacity group-hover/note:opacity-100 focus-within:opacity-100 ${
              selected || editable ? "opacity-100" : "opacity-0"
            }`}>
            <Popover>
              <PopoverTrigger
                aria-label="Note color"
                className="block size-3 rounded-full ring-2 ring-card"
                style={{ backgroundColor: data.color }}
              />
              <PopoverContent
                side="top"
                align="end"
                className="flex w-auto gap-1.5 p-2">
                {groupColorPalette.map((color, index) => (
                  <button
                    key={color}
                    aria-label={`Color ${index + 1}`}
                    onClick={() => updateNoteColor(id, color)}
                    className="relative flex h-5 w-5 items-center justify-center rounded-full transition-transform hover:scale-110"
                    style={{
                      backgroundColor: color,
                      boxShadow:
                        color === data.color
                          ? "0 0 0 2px var(--popover), 0 0 0 3.5px var(--foreground)"
                          : undefined,
                    }}>
                    {color === data.color && (
                      <Check
                        size={11}
                        className="text-neutral-900"
                        strokeWidth={3}
                      />
                    )}
                  </button>
                ))}
              </PopoverContent>
            </Popover>
          </div>
        )}

        <NoteEditor
          text={data.text}
          color={data.color}
          editable={editable}
          onCommit={(markdown) => updateNoteText(id, markdown)}
          onFinish={() => setEditing(false)}
        />

        {!readOnly && !editable && empty && (
          <p className="pointer-events-none absolute inset-x-5 top-4 text-[13px] text-muted-foreground">
            Double-click to write...
          </p>
        )}
        {!readOnly && !editable && !empty && (
          <p className="pointer-events-none absolute right-3 bottom-2 font-mono text-[11px] text-muted-foreground opacity-0 transition-opacity group-hover/note:opacity-70">
            Double-click to edit
          </p>
        )}
        {editable && (
          <p className="mt-2 shrink-0 font-mono text-[11px] text-muted-foreground">
            Esc to finish · / for blocks · select text to format
          </p>
        )}
      </div>
    </>
  );
}
