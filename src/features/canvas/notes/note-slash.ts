import { Extension, type Editor, type Range } from "@tiptap/core";
import Suggestion from "@tiptap/suggestion";

export type SlashItemId =
  | "title"
  | "heading"
  | "bullet"
  | "ordered"
  | "checklist"
  | "divider";

export interface SlashItem {
  id: SlashItemId;
  label: string;
  // The Markdown that makes the same block, shown beside the name.
  hint: string;
  keywords: string[];
  run: (editor: Editor, range: Range) => void;
}

// Every block first removes the typed "/" and anything typed after it.
const clear = (editor: Editor, range: Range) =>
  editor.chain().focus().deleteRange(range);

export const SLASH_ITEMS: SlashItem[] = [
  {
    id: "title",
    label: "Title",
    hint: "#",
    keywords: ["heading", "h1", "header", "big"],
    run: (editor, range) =>
      clear(editor, range).setNode("heading", { level: 1 }).run(),
  },
  {
    id: "heading",
    label: "Section heading",
    hint: "##",
    keywords: ["h2", "label", "subheading", "section"],
    run: (editor, range) =>
      clear(editor, range).setNode("heading", { level: 2 }).run(),
  },
  {
    id: "bullet",
    label: "Bulleted list",
    hint: "-",
    keywords: ["list", "ul", "unordered", "bullets"],
    run: (editor, range) => clear(editor, range).toggleBulletList().run(),
  },
  {
    id: "ordered",
    label: "Numbered list",
    hint: "1.",
    keywords: ["list", "ol", "steps", "ordered", "numbers"],
    run: (editor, range) => clear(editor, range).toggleOrderedList().run(),
  },
  {
    id: "checklist",
    label: "Checklist",
    hint: "[ ]",
    keywords: ["todo", "task", "tasks", "check"],
    run: (editor, range) => clear(editor, range).toggleTaskList().run(),
  },
  {
    id: "divider",
    label: "Divider",
    hint: "---",
    keywords: ["line", "rule", "hr", "separator"],
    run: (editor, range) => clear(editor, range).setHorizontalRule().run(),
  },
];

export function filterSlashItems(query: string): SlashItem[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return SLASH_ITEMS;
  return SLASH_ITEMS.filter(
    (item) =>
      item.label.toLowerCase().includes(needle) ||
      item.keywords.some((keyword) => keyword.startsWith(needle)),
  );
}

export interface SlashState {
  items: SlashItem[];
  // Where the typed "/" is on screen, so the menu can sit under it.
  rect: DOMRect | null;
  command: (item: SlashItem) => void;
}

export interface SlashHandlers {
  // Called with the menu's state as it opens and changes, and null when it
  // closes.
  onChange: (state: SlashState | null) => void;
  // Returns true when the menu used the key.
  onKeyDown: (event: KeyboardEvent) => boolean;
}

export function createSlashExtension(handlers: SlashHandlers) {
  return Extension.create({
    name: "slashMenu",
    addProseMirrorPlugins() {
      return [
        Suggestion<SlashItem, SlashItem>({
          editor: this.editor,
          char: "/",
          items: ({ query }) => filterSlashItems(query),
          command: ({ editor, range, props }) => props.run(editor, range),
          render: () => {
            // The plugin reports its own item list a moment after each
            // keystroke, and an empty one before that. The query is known at
            // once, so the list is worked out from it and the menu never
            // blinks shut while you type.
            const state = (props: {
              query: string;
              clientRect?: (() => DOMRect | null) | null;
              command: (item: SlashItem) => void;
            }): SlashState => ({
              items: filterSlashItems(props.query),
              rect: props.clientRect?.() ?? null,
              command: props.command,
            });
            return {
              onStart: (props) => handlers.onChange(state(props)),
              onUpdate: (props) => handlers.onChange(state(props)),
              onKeyDown: ({ event }) => handlers.onKeyDown(event),
              onExit: () => handlers.onChange(null),
            };
          },
        }),
      ];
    },
  });
}
