"use client";

import { memo, type CSSProperties, type MouseEvent } from "react";
import {
  NodeResizeControl,
  ResizeControlVariant,
  useViewportStore,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { TopologyNoteData } from "@/lib/topology/types";
import { NoteEditor } from "./note-editor";
import { titleOf, toggleTask } from "./note-tasks";
import { NoteToolbar } from "./note-toolbar";

const FAR = 0.45;
const SIDES = ["left", "right"] as const;

// A piece of paper that is as tall as what is written on it. Only its width is
// set by hand.
export const NoteNode = memo(function NoteNode({
  id,
  data,
  selected,
}: NodeProps<Node<TopologyNoteData, "note">>) {
  const updateNoteText = useTopologyStore((s) => s.updateNoteText);
  const editing = useTopologyStore((s) => s.writing === id);
  const write = useTopologyStore((s) => s.write);
  const readOnly = useTopologyStore((s) => s.readOnly);
  const far = useViewportStore((s) => s.transform[2] < FAR);
  const empty = !data.text.trim();

  const tick = (event: MouseEvent<HTMLElement>) => {
    const box = event.target;
    if (editing || readOnly || !(box instanceof HTMLInputElement)) return;
    event.preventDefault();
    event.stopPropagation();
    const boxes = event.currentTarget.querySelectorAll("input[type=checkbox]");
    const next = toggleTask(data.text, [...boxes].indexOf(box));
    // A cancelled click puts the box back afterwards, so the change waits.
    setTimeout(() => updateNoteText(id, next));
  };

  return (
    <>
      {selected &&
        !readOnly &&
        !editing &&
        SIDES.map((side) => (
          <NodeResizeControl
            key={side}
            position={side}
            variant={ResizeControlVariant.Line}
            minWidth={180}
            maxWidth={640}
            className="resize-side"
          />
        ))}
      <div
        onClickCapture={tick}
        onDoubleClick={() => !readOnly && write(id)}
        data-far={(far && !editing && !empty) || undefined}
        className={`note relative min-h-24 rounded-[10px] px-4.5 py-4 ${selected || editing ? "is-selected" : ""} ${editing ? "nopan" : ""}`}
        style={{ "--own": data.color } as CSSProperties}>
        <NoteEditor
          text={data.text}
          color={data.color}
          editable={editing}
          tools={(editor) => (
            <NoteToolbar id={id} editor={editor} onDone={() => write(null)} />
          )}
          onCommit={(text) => updateNoteText(id, text)}
          onFinish={() => write(null)}
        />
        {empty && !editing && !readOnly && (
          <p className="pointer-events-none absolute top-4 left-4.5 text-[13px] opacity-70">
            Double-click to write
          </p>
        )}
        {far && !editing && !empty && (
          <p aria-hidden className="note-title">
            {titleOf(data.text)}
          </p>
        )}
      </div>
    </>
  );
});
