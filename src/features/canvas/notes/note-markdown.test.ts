// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import {
  createNoteExtensions,
  loadNoteMarkdown,
  readNoteMarkdown,
} from "./note-markdown";

function load(markdown: string) {
  const editor = new Editor({ extensions: createNoteExtensions() });
  loadNoteMarkdown(editor, markdown);
  const result = { markdown: readNoteMarkdown(editor), html: editor.getHTML() };
  editor.destroy();
  return result;
}

describe("note markdown", () => {
  it("round-trips the formatting notes use", () => {
    const text =
      "## Try it\n\n1. **Kill the worker.** Clients still get responses.\n2. Apply a `3× Spike` from **Load**.";
    expect(load(text).markdown).toBe(text);
  });

  it("round-trips bullet lists, checklists, dividers and titles", () => {
    const text = "# Title\n\n- a\n- b\n\n---\n\n- [ ] todo\n- [x] done";
    expect(load(text).markdown).toBe(text);
  });

  it("keeps single line breaks from notes written as plain text", () => {
    expect(load("line one\nline two").markdown).toBe("line one\nline two");
  });

  it("adds no blank lines at the end", () => {
    expect(load("## Try it\n\n1. one").markdown).toBe("## Try it\n\n1. one");
  });

  it("loads an empty note as empty text", () => {
    expect(load("").markdown).toBe("");
  });

  it("drops raw HTML", () => {
    const { html } = load("hello <img src=x onerror=alert(1)> world");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("onerror");
  });

  it("drops script tags", () => {
    const { html } = load("<script>alert(1)</script>\n\nok");
    expect(html).not.toContain("<script");
    expect(html).toContain("ok");
  });

  it("does not render links or images", () => {
    const { html } = load(
      "[x](javascript:alert(1)) ![alt](https://example.com/a.png)",
    );
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("javascript:");
  });
});
