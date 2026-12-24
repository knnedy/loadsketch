"use client";

import "./note-prose.css";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import {
  createNoteExtensions,
  loadNoteMarkdown,
  readNoteMarkdown,
} from "./note-markdown";
import type { SlashHandlers, SlashState } from "./note-slash";
import { cn } from "@/lib/utils";
import { NoteToolbar } from "./note-toolbar";
import { SlashMenu } from "./note-slash-menu";

// Typing is written to the store after a pause, so a burst of typing is one
// undo step instead of one per keystroke.
const COMMIT_DELAY_MS = 500;

const itemKey = (state: SlashState) =>
  state.items.map((item) => item.id).join(",");

export function NoteEditor({
  text,
  color,
  editable,
  host,
  tools,
  onCommit,
  onFinish,
}: {
  text: string;
  color: string;
  editable: boolean;
  // Where the "/" menu opens. The page's body when left out.
  host?: HTMLElement | null;
  // Replaces the toolbar that floats above selected text.
  tools?: (editor: Editor) => ReactNode;
  onCommit: (markdown: string) => void;
  onFinish: () => void;
}) {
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

  // The "/" menu. The editor asks for keys synchronously, so the current
  // menu and highlight are also kept in refs.
  const [slash, setSlash] = useState<SlashState | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const slashRef = useRef<SlashState | null>(null);
  const slashIndexRef = useRef(0);

  const highlight = useCallback((next: number) => {
    slashIndexRef.current = next;
    setSlashIndex(next);
  }, []);

  const slashHandlers = useMemo<SlashHandlers>(
    () => ({
      onChange: (next) => {
        const previous = slashRef.current;
        slashRef.current = next;
        // The highlight goes back to the top when the list changes.
        if (!next || !previous || itemKey(next) !== itemKey(previous)) {
          slashIndexRef.current = 0;
          setSlashIndex(0);
        }
        setSlash(next);
      },
      onKeyDown: (event) => {
        const state = slashRef.current;
        if (!state || state.items.length === 0) return false;
        const count = state.items.length;
        switch (event.key) {
          case "ArrowDown":
            highlight((slashIndexRef.current + 1) % count);
            return true;
          case "ArrowUp":
            highlight((slashIndexRef.current + count - 1) % count);
            return true;
          case "Enter":
          case "Tab":
            state.command(state.items[slashIndexRef.current] ?? state.items[0]);
            return true;
          default:
            return false;
        }
      },
    }),
    [highlight],
  );

  const extensions = useMemo(
    // The handlers read refs only when an editor event fires, never in render.
    // eslint-disable-next-line react-hooks/refs
    () => createNoteExtensions(slashHandlers),
    [slashHandlers],
  );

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
        // With the "/" menu open, Escape closes the menu first.
        if (slashRef.current && slashRef.current.items.length > 0) return false;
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
      slashRef.current = null;
      setSlash(null);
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

  const menuOpen = editable && slash !== null && slash.items.length > 0;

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
      {editable &&
        editor &&
        (tools ? tools(editor) : <NoteToolbar editor={editor} />)}
      {menuOpen && (
        <SlashMenu
          state={slash}
          index={slashIndex}
          host={host}
          onHover={highlight}
        />
      )}
    </div>
  );
}
