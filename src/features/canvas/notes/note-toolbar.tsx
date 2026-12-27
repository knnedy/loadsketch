"use client";

import type { Editor } from "@tiptap/core";
import { NodeToolbar, Position } from "@xyflow/react";
import { ColourPicker } from "../components/colour-picker";
import { NOTE_TOOLS, useActiveTools } from "./note-formats";

// Shown for as long as a note is being written, so nothing has to be selected
// first to find it.
export function NoteToolbar({
  id,
  editor,
  onDone,
}: {
  id: string;
  editor: Editor;
  onDone: () => void;
}) {
  const active = useActiveTools(editor);
  return (
    <NodeToolbar nodeId={id} isVisible position={Position.Top} offset={10}>
      <div
        role="toolbar"
        aria-label="Format the note"
        // Pressing a button must not take the caret out of the note. Without
        // `nopan` the canvas takes the press first.
        onMouseDown={(event) => event.preventDefault()}
        className="panel nopan flex items-center p-1">
        {NOTE_TOOLS.map((group, i) => (
          <div key={i} className="flex items-center">
            {i > 0 && <span aria-hidden className="mx-1 h-4 w-px bg-border" />}
            {group.map(({ id: tool, label, icon: Sign, run }) => (
              <button
                key={tool}
                type="button"
                aria-label={label}
                title={label}
                aria-pressed={active[tool]}
                onClick={() => run(editor)}
                className="press grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground aria-pressed:bg-(--track) aria-pressed:text-foreground">
                <Sign className="size-4" />
              </button>
            ))}
          </div>
        ))}
        <span aria-hidden className="mx-1 h-4 w-px bg-border" />
        <ColourPicker id={id} look="note" writing />
        <span aria-hidden className="mx-1 h-4 w-px bg-border" />
        <button
          type="button"
          title="Finish writing (Esc)"
          onClick={onDone}
          className="press h-8 rounded-lg px-2.5 text-[13px] font-medium hover:bg-(--hover)">
          Done
        </button>
      </div>
    </NodeToolbar>
  );
}
