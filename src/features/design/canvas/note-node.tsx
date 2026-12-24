"use client";

import { memo, useEffect, useState } from "react";
import { NodeResizer, type Node, type NodeProps } from "@xyflow/react";
import { NoteEditor } from "@/features/canvas/notes/note-editor";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { TopologyNoteData } from "@/lib/topology/types";

export const NoteNode = memo(function NoteNode({
  id,
  data,
  selected,
}: NodeProps<Node<TopologyNoteData, "note">>) {
  const updateNoteText = useTopologyStore((s) => s.updateNoteText);
  const justAdded = useTopologyStore((s) => s.selectedNodeId === id);
  // A new note is empty and selected, so it opens ready to type, once React
  // Flow has measured it. Until then it is hidden and can't take the keyboard.
  const [fresh] = useState(() => !data.text && justAdded);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!fresh) return;
    const timer = setTimeout(() => setEditing(true), 60);
    return () => clearTimeout(timer);
  }, [fresh]);
  const empty = !data.text.trim();
  return (
    <>
      <NodeResizer
        minWidth={180}
        minHeight={100}
        isVisible={selected && !editing}
        handleClassName="resize-handle"
        lineClassName="resize-line"
      />
      <div
        onDoubleClick={() => setEditing(true)}
        className={`note group/note relative flex size-full flex-col overflow-hidden rounded-[14px] border px-4 py-3.5 ${selected || editing ? "is-selected" : ""} ${editing ? "nopan" : ""}`}
        style={{ "--own": data.color } as React.CSSProperties}>
        <NoteEditor
          text={data.text}
          color={data.color}
          editable={editing}
          onCommit={(text) => updateNoteText(id, text)}
          onFinish={() => setEditing(false)}
        />
        {empty && !editing && (
          <p className="pointer-events-none absolute text-[13px] text-muted-foreground">
            Double-click to write
          </p>
        )}
        {editing && (
          <p className="mt-2 shrink-0 text-xs text-muted-foreground">
            / for headings and lists. Esc when done.
          </p>
        )}
      </div>
    </>
  );
});
