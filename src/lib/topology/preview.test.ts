import { describe, expect, it } from "vitest";
import { buildProjectPreview, formatPreviewCounts } from "./preview";
import { sample } from "./sample";
import type { AppNode } from "./types";

const preview = buildProjectPreview(sample.nodes, sample.edges)!;

describe("the small picture of a diagram", () => {
  it("gives each component its logo and each group its colour", () => {
    const parts = preview.nodes.filter((node) => node.kind === "component");
    const areas = preview.nodes.filter((node) => node.kind === "group");
    expect(parts.every((node) => node.icon && node.tint)).toBe(true);
    expect(areas.length).toBeGreaterThan(0);
    expect(areas.every((node) => /^#[0-9a-f]{6}$/i.test(node.color!))).toBe(true);
  });

  it("places what is in a group on the canvas, and leaves notes out", () => {
    const child = sample.nodes.find((node) => node.parentId) as AppNode;
    const parent = sample.nodes.find((node) => node.id === child.parentId)!;
    expect(preview.nodes).toContainEqual(
      expect.objectContaining({
        x: parent.position.x + child.position.x,
        y: parent.position.y + child.position.y,
      }),
    );
    const notes = sample.nodes.filter((node) => node.type === "note");
    expect(preview.nodes).toHaveLength(sample.nodes.length - notes.length);
  });

  it("has nothing to draw for an empty diagram", () => {
    expect(buildProjectPreview([], [])).toBeNull();
    expect(formatPreviewCounts(null)).toBe("No components");
  });
});
