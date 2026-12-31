// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { createNoteExtensions, readNoteMarkdown } from "./note-markdown";
import {
  SLASH_ITEMS,
  filterSlashItems,
  type SlashItem,
  type SlashState,
} from "./note-slash";

const ids = (items: SlashItem[]) => items.map((item) => item.id);

describe("filterSlashItems", () => {
  it("lists every block for an empty query", () => {
    expect(ids(filterSlashItems(""))).toEqual([
      "title",
      "heading",
      "bullet",
      "ordered",
      "checklist",
      "divider",
    ]);
  });

  it("matches names and keywords, ignoring case", () => {
    expect(ids(filterSlashItems("CHE"))).toEqual(["checklist"]);
    expect(ids(filterSlashItems("todo"))).toEqual(["checklist"]);
    expect(ids(filterSlashItems("list"))).toEqual([
      "bullet",
      "ordered",
      "checklist",
    ]);
  });

  it("is empty when nothing matches", () => {
    expect(filterSlashItems("zzz")).toEqual([]);
  });
});

describe("slash blocks", () => {
  // The note holds a lone "/", which is the text from position 1 to 2.
  function run(id: SlashItem["id"]) {
    const editor = new Editor({ extensions: createNoteExtensions() });
    editor.commands.setContent("/", { contentType: "markdown" });
    const item = SLASH_ITEMS.find((candidate) => candidate.id === id)!;
    item.run(editor, { from: 1, to: 2 });
    return editor;
  }

  it("makes a title", () => {
    const editor = run("title");
    expect(editor.isActive("heading", { level: 1 })).toBe(true);
    expect(editor.getText()).not.toContain("/");
    editor.destroy();
  });

  it("makes a section heading", () => {
    const editor = run("heading");
    expect(editor.isActive("heading", { level: 2 })).toBe(true);
    editor.destroy();
  });

  it.each([
    ["bullet", "bulletList"],
    ["ordered", "orderedList"],
    ["checklist", "taskList"],
  ] as const)("makes a %s", (id, node) => {
    const editor = run(id);
    expect(editor.isActive(node)).toBe(true);
    expect(editor.getText()).not.toContain("/");
    editor.destroy();
  });

  it("adds a divider and leaves the caret on a new line after it", () => {
    const editor = run("divider");
    expect(readNoteMarkdown(editor)).toContain("---");
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    editor.destroy();
  });
});

describe("slash menu in the editor", () => {
  it("opens on a slash, narrows as you type and closes on a space", () => {
    const changes: (SlashState | null)[] = [];
    const editor = new Editor({
      extensions: createNoteExtensions({
        onChange: (state) => changes.push(state),
        onKeyDown: () => false,
      }),
    });

    editor.commands.insertContent("/");
    expect(ids(changes.at(-1)!.items)).toHaveLength(6);

    editor.commands.insertContent("che");
    expect(ids(changes.at(-1)!.items)).toEqual(["checklist"]);

    editor.commands.insertContent(" ");
    expect(changes.at(-1)).toBeNull();
    editor.destroy();
  });

  it("does not open for a slash inside a word", () => {
    const changes: (SlashState | null)[] = [];
    const editor = new Editor({
      extensions: createNoteExtensions({
        onChange: (state) => changes.push(state),
        onKeyDown: () => false,
      }),
    });
    editor.commands.insertContent("and/or");
    expect(changes.filter(Boolean)).toHaveLength(0);
    editor.destroy();
  });
});
