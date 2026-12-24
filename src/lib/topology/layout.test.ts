import { describe, expect, it } from "vitest";
import { newEdge } from "./connection";
import { tidyLayout } from "./layout";
import { boxOf } from "./placement";
import type { AppNode } from "./types";

const card = (id: string, parentId?: string): AppNode => ({
  id,
  type: "component",
  position: { x: 0, y: 0 },
  measured: { width: 216, height: 132 },
  data: { componentId: "redis", label: id, category: "cache" },
  ...(parentId && { parentId }),
});
const group = (id: string): AppNode => ({
  id,
  type: "group-container",
  position: { x: 0, y: 0 },
  style: { width: 320, height: 220 },
  data: { label: id, color: "#000" },
});

describe("tidyLayout", () => {
  it("keeps cards apart at their real size", async () => {
    const nodes = ["a", "b", "c"].map((id) => card(id));
    const links = [
      newEdge({ source: "a", target: "b" }),
      newEdge({ source: "a", target: "c" }),
    ];
    const [a, b, c] = await tidyLayout(nodes, links);
    expect(b.position.x).toBeGreaterThanOrEqual(a.position.x + 216);
    expect(Math.abs(b.position.y - c.position.y)).toBeGreaterThanOrEqual(132);
  });

  it("puts a group after what sends it traffic, though the link crosses in", async () => {
    const nodes = [group("g"), card("inside", "g"), card("before")];
    const links = [newEdge({ source: "before", target: "inside" })];
    const tidy = await tidyLayout(nodes as AppNode[], links);
    const at = (id: string) =>
      boxOf(tidy.find((n) => n.id === id) as AppNode, tidy as AppNode[]);
    expect(at("inside").x).toBeGreaterThanOrEqual(at("before").x + 216);
    expect(at("inside").x + 216).toBeLessThanOrEqual(at("g").x + at("g").width);
  });

  it("moves notes that end up under a card, and leaves the others", async () => {
    const note = (id: string, x: number, y: number): AppNode => ({
      id,
      type: "note",
      position: { x, y },
      style: { width: 200, height: 100 },
      data: { text: id, color: "#000000" },
    });
    const nodes = [
      card("a"),
      note("hit", 20, 20),
      note("hit too", 30, 30),
      note("clear", 0, -400),
    ];
    const [a, hit, too, clear] = await tidyLayout(nodes, []);
    expect(hit.position.y).toBeGreaterThanOrEqual(a.position.y + 132);
    expect(too.position.x).toBeGreaterThanOrEqual(hit.position.x + 200);
    expect(clear.position).toEqual({ x: 0, y: -400 });
  });
});
