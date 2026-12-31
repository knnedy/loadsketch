import { expect, it } from "vitest";
import { cardOf, isArea, isPart, lookOf } from "@/lib/topology/kinds";
import { boxOf } from "@/lib/topology/placement";
import type { AppNode } from "@/lib/topology/types";
import { buildTemplate, templates } from "./templates";

it.each(templates.map((template) => [template.name, template] as const))(
  "%s has room for every card, inside its group",
  (_, template) => {
    let next = 0;
    const built = buildTemplate(template, () => next++, { x: 0, y: 0 });
    const nodes = (built.nodes as AppNode[]).map((node) =>
      isPart(node)
        ? { ...node, measured: cardOf(lookOf(node.data).preset) }
        : node,
    );
    const items = nodes
      .filter((node) => !isArea(node))
      .map((node) => ({ node, box: boxOf(node, nodes) }));
    items.forEach(({ node, box: a }, i) => {
      for (const { box: b } of items.slice(i + 1)) {
        const apart =
          a.x + a.width < b.x ||
          b.x + b.width < a.x ||
          a.y + a.height < b.y ||
          b.y + b.height < a.y;
        expect(apart).toBe(true);
      }
      const area = nodes.find((item) => item.id === node.parentId);
      if (!area || !isPart(node)) return;
      const around = boxOf(area, nodes);
      expect(a.y).toBeGreaterThan(around.y + 30);
      expect(a.x + a.width).toBeLessThan(around.x + around.width);
      expect(a.y + a.height).toBeLessThan(around.y + around.height);
    });
  },
);
