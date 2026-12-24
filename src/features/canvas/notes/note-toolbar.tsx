"use client";

import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  Bold,
  Code,
  Heading2,
  Italic,
  List,
  ListChecks,
  ListOrdered,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type ToolId =
  | "bold"
  | "italic"
  | "code"
  | "heading"
  | "bullet"
  | "ordered"
  | "checklist";

interface Tool {
  id: ToolId;
  label: string;
  icon: LucideIcon;
  run: (editor: Editor) => void;
}

export const NOTE_TOOLS: Tool[][] = [
  [
    {
      id: "bold",
      label: "Bold",
      icon: Bold,
      run: (editor) => editor.chain().focus().toggleBold().run(),
    },
    {
      id: "italic",
      label: "Italic",
      icon: Italic,
      run: (editor) => editor.chain().focus().toggleItalic().run(),
    },
    {
      id: "code",
      label: "Code",
      icon: Code,
      run: (editor) => editor.chain().focus().toggleCode().run(),
    },
  ],
  [
    {
      id: "heading",
      label: "Section heading",
      icon: Heading2,
      run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      id: "bullet",
      label: "Bulleted list",
      icon: List,
      run: (editor) => editor.chain().focus().toggleBulletList().run(),
    },
    {
      id: "ordered",
      label: "Numbered list",
      icon: ListOrdered,
      run: (editor) => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      id: "checklist",
      label: "Checklist",
      icon: ListChecks,
      run: (editor) => editor.chain().focus().toggleTaskList().run(),
    },
  ],
];

const ALL_TOOLS = NOTE_TOOLS.flat();

function isActive(editor: Editor, id: ToolId): boolean {
  switch (id) {
    case "bold":
      return editor.isActive("bold");
    case "italic":
      return editor.isActive("italic");
    case "code":
      return editor.isActive("code");
    case "heading":
      return editor.isActive("heading");
    case "bullet":
      return editor.isActive("bulletList");
    case "ordered":
      return editor.isActive("orderedList");
    case "checklist":
      return editor.isActive("taskList");
  }
}

export function useActiveTools(editor: Editor) {
  return useEditorState({
    editor,
    selector: ({ editor: current }) =>
      Object.fromEntries(
        ALL_TOOLS.map((tool) => [tool.id, isActive(current, tool.id)]),
      ) as Record<ToolId, boolean>,
  });
}

// Floats above the selection. It is attached to the page, not the canvas, so
// it stays the same size however far the diagram is zoomed.
export function NoteToolbar({ editor }: { editor: Editor }) {
  const active = useActiveTools(editor);

  return (
    <BubbleMenu
      editor={editor}
      updateDelay={80}
      appendTo={() => document.body}
      options={{ strategy: "fixed", placement: "top", offset: 8 }}
      // Keeps the selection: pressing a button must not move focus.
      onMouseDown={(event) => event.preventDefault()}
      className="z-50 flex items-center rounded-[10px] border border-border bg-popover p-1 shadow-xl">
      {NOTE_TOOLS.map((group, index) => (
        <div key={index} className="flex items-center gap-0.5">
          {index > 0 && <span className="mx-1 h-4 w-px bg-border" />}
          {group.map((tool) => (
            <button
              key={tool.id}
              type="button"
              title={tool.label}
              aria-label={tool.label}
              aria-pressed={active[tool.id]}
              onClick={() => tool.run(editor)}
              className={cn(
                "flex size-7 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                active[tool.id]
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}>
              <tool.icon size={14} />
            </button>
          ))}
        </div>
      ))}
    </BubbleMenu>
  );
}
