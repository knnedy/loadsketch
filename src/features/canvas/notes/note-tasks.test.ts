import { describe, expect, it } from "vitest";
import { titleOf, toggleTask } from "./note-tasks";

const note = "# Flash sale\n\n- [ ] One\n- [x] Two\n- plain";

describe("toggleTask", () => {
  it("ticks and clears only the box asked for", () => {
    expect(toggleTask(note, 0)).toBe(note.replace("[ ] One", "[x] One"));
    expect(toggleTask(note, 1)).toBe(note.replace("[x] Two", "[ ] Two"));
  });
  it("leaves the note alone when there is no such box", () => {
    expect(toggleTask(note, 2)).toBe(note);
  });
});

describe("titleOf", () => {
  it("reads the first line as plain words", () => {
    expect(titleOf("\n## **Flash** sale\nmore")).toBe("Flash sale");
    expect(titleOf("- [ ] `Ship` it")).toBe("Ship it");
    expect(titleOf("  ")).toBe("");
  });
});
