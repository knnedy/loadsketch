"use client";

import "./note-prose.css";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type CSSProperties,
} from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import {
  createNoteExtensions,
  loadNoteMarkdown,
  readNoteMarkdown,
} from "@/lib/note-editor";
import { cn } from "@/lib/utils";
import { NoteToolbar } from "./note-toolbar";

// Typing is written to the store after a pause, so a burst of typing is one
// undo step instead of one per keystroke.
const COMMIT_DELAY_MS = 500;

export function NoteEditor({
  text,
  color,
  editable,
  onCommit,
  onFinish,
}: {
  text: string;
  color: string;
  editable: boolean;
  onCommit: (markdown: string) => void;
  onFinish: () => void;
}) {
  const extensions = useMemo(() => createNoteExtensions(), []);

  const onCommitRef = useRef(onCommit);
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onCommitRef.current = onCommit;
    onFinishRef.current = onFinish;
  });

  // The Markdown the store is known to hold, and any typing not yet saved.
  const syncedRef = useRef(text);
  const pendingRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (pending === null || pending === syncedRef.current) return;
    syncedRef.current = pending;
    onCommitRef.current(pending);
  }, []);

  const editor = useEditor({
    extensions,
    content: text,
    contentType: "markdown",
    editable,
    // The page is also rendered on the server, where there is no DOM yet.
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "note-prose", "aria-label": "Note text" },
      handleKeyDown: (_view, event) => {
        if (event.key !== "Escape") return false;
        onFinishRef.current();
        return true;
      },
    },
    onUpdate: ({ editor: current }) => {
      pendingRef.current = readNoteMarkdown(current);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(flush, COMMIT_DELAY_MS);
    },
    onBlur: () => {
      flush();
      onFinishRef.current();
    },
  });

  // Entering edit mode puts the caret at the end; leaving it drops focus.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.setEditable(editable, false);
    if (editable) editor.commands.focus("end");
    else editor.commands.blur();
  }, [editor, editable]);

  // Text that changed from outside, like a restored version.
  useEffect(() => {
    if (!editor || editor.isDestroyed || text === syncedRef.current) return;
    syncedRef.current = text;
    loadNoteMarkdown(editor, text);
  }, [editor, text]);

  // Leaving the canvas mid-sentence still saves what was typed.
  useEffect(() => flush, [flush]);

  return (
    <div
      className={cn(
        "nopan min-h-0 flex-1",
        editable
          ? "nodrag nowheel overflow-y-auto"
          : "overflow-hidden select-none",
      )}
      style={{ "--note": color } as CSSProperties}
      // While typing, keys belong to the note and not to canvas shortcuts.
      onKeyDown={editable ? (event) => event.stopPropagation() : undefined}>
      <EditorContent editor={editor} />
      {editable && editor && <NoteToolbar editor={editor} />}
    </div>
  );
}
