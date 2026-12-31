import { expect, it } from "vitest";
import { templates } from "@/lib/catalog/templates";
import type { AppNode } from "@/lib/topology/types";
import { createTopologyStore } from "./topology-store";

function bounds(nodes: AppNode[]) {
  const top = nodes.filter((node) => !node.parentId);
  const width = (node: AppNode) => Number(node.style?.width ?? 160);
  return {
    left: Math.min(...top.map((node) => node.position.x)),
    right: Math.max(...top.map((node) => node.position.x + width(node))),
    top: Math.min(...top.map((node) => node.position.y)),
  };
}

it("places each template to the right of what is already there", () => {
  const store = createTopologyStore();
  const inserted = [...templates, templates[0]].map((template) => {
    const before = store.getState().nodes.length;
    store.getState().insertTemplate(template);
    return bounds(store.getState().nodes.slice(before));
  });

  expect(inserted[0]).toMatchObject({ left: 0, top: 0 });
  for (let i = 1; i < inserted.length; i++) {
    expect(inserted[i].left).toBeGreaterThan(inserted[i - 1].right);
    expect(inserted[i].top).toBe(inserted[0].top);
  }
  const ids = store.getState().nodes.map((node) => node.id);
  expect(new Set(ids).size).toBe(ids.length);
});
