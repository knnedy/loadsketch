import type { Editor, Extensions } from "@tiptap/core";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { createSlashExtension, type SlashHandlers } from "./note-slash";

// Notes are stored as Markdown in `data.text`. The schema is deliberately
// small: raw HTML, links and images are not part of it, so anything of that
// kind in a note is dropped on load and a note can never carry markup into
// the page.
//
// `slash` wires up the "/" block menu. Without it a note is still fully
// editable, which is all that loading and saving need.
export function createNoteExtensions(slash?: SlashHandlers): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      blockquote: false,
      codeBlock: false,
      link: false,
      strike: false,
      underline: false,
      // The trailing empty paragraph would add blank lines to the Markdown.
      trailingNode: false,
    }),
    TaskList,
    TaskItem.configure({ nested: false }),
    Placeholder.configure({
      placeholder: "Write a note... type / for blocks",
      showOnlyWhenEditable: true,
    }),
    Markdown,
    ...(slash ? [createSlashExtension(slash)] : []),
  ];
}

export function readNoteMarkdown(editor: Editor): string {
  return editor.getMarkdown().trim();
}

// Loading never counts as an edit, so it doesn't trigger a save.
export function loadNoteMarkdown(editor: Editor, markdown: string): void {
  editor.commands.setContent(markdown, {
    contentType: "markdown",
    emitUpdate: false,
  });
}
