import { describe, expect, it } from "vitest";
import { templates } from "@/lib/catalog/template-list";
import { buildTemplate } from "@/lib/catalog/templates";
import { cardSize } from "./card-size";
import { isPart } from "./kinds";
import { boxOf, spotOutside, type Box } from "./placement";
import type { AppNode } from "./types";

const apart = (a: Box, b: Box) =>
  a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height;

describe("leaving a group", () => {
  it.each(templates.map((template) => [template.name, template] as const))(
    "puts it outside, on nothing else: %s",
    (_, template) => {
      let id = 0;
      const built = buildTemplate(template, () => ++id, { x: 0, y: 0 });
      const nodes = (built.nodes as AppNode[]).map((node) =>
        isPart(node) ? { ...node, measured: cardSize(node.data) } : node,
      );
      const outside = nodes.filter((node) => !node.parentId).map((node) => boxOf(node, nodes));
      for (const node of nodes.filter((item) => item.parentId)) {
        const box = { ...boxOf(node, nodes), ...spotOutside(node, nodes) };
        expect(outside.every((other) => apart(box, other))).toBe(true);
      }
    },
  );

  it("takes the shortest way out and passes what is there and the bar above", () => {
    const at = (id: string, x: number, y: number, width: number, height: number, parentId?: string) =>
      ({ id, position: { x, y }, width, height, parentId, type: parentId ? "component" : "group-container", data: {} }) as never;
    const inside = at("card", 150, 60, 100, 100, "group");
    const group = at("group", 0, 0, 400, 180);
    expect(spotOutside(inside, [group, inside])).toEqual({ x: 150, y: 204 });
    const below = at("other", 0, 200, 400, 300);
    expect(spotOutside(inside, [group, below, inside])).toEqual({ x: 150, y: -180 });
  });
});
