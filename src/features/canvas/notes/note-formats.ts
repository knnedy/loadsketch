"use client";

import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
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
