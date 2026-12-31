import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { templates } from "@/lib/catalog/template-list";
import { buildTemplate } from "@/lib/catalog/templates";
import { cardSize } from "../card-size";
import { newEdge } from "../connection";
import { STEP } from "../grid";
import { isArea, isNote, isPart } from "../kinds";
import { boxOf, type Box } from "../placement";
import type { AppEdge, AppNode } from "../types";
import { tidyLayout } from "./layout";

const card = (id: string, parentId?: string, x = 0, y = 0): AppNode => ({
  id,
  type: "component",
  position: { x, y },
  measured: { width: 176, height: 104 },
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
const note = (id: string, x: number, y: number, parentId?: string): AppNode => ({
  id,
  type: "note",
  position: { x, y },
  style: { width: 200, height: 100 },
  data: { text: id, color: "#000000" },
  ...(parentId && { parentId }),
});
const link = (source: string, target: string) => newEdge({ source, target });

const boxesOf = (nodes: AppNode[]) =>
  new Map(nodes.map((node) => [node.id, boxOf(node, nodes)]));
const touch = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const holds = (outer: Box, inner: Box) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;

// Pairs that are on top of each other, and items on the wrong side of a group.
function faultsIn(nodes: AppNode[]): string[] {
  const boxes = boxesOf(nodes);
  const faults: string[] = [];
  nodes.forEach((a, i) => {
    for (const b of nodes.slice(i + 1)) {
      const [one, other] = [boxes.get(a.id)!, boxes.get(b.id)!];
      if (a.parentId === b.id || b.parentId === a.id) {
        const [outer, inner] = a.parentId ? [other, one] : [one, other];
        if (!holds(outer, inner)) faults.push(`${a.id} and ${b.id} are apart`);
      } else if (touch(one, other)) faults.push(`${a.id} covers ${b.id}`);
    }
  });
  return faults;
}

const built = templates.map((template) => {
  let id = 0;
  const { nodes, edges } = buildTemplate(template, () => ++id, { x: 0, y: 0 });
  const sized = (nodes as AppNode[]).map((node) =>
    isPart(node) ? { ...node, measured: cardSize(node.data) } : node,
  );
  return { id: template.id, nodes: sized, edges: edges as AppEdge[] };
});

const scrambled = (nodes: AppNode[], places: { x: number; y: number }[]) =>
  nodes.map((node, i) => ({ ...node, position: places[i % places.length] }));

const place = fc.record({
  x: fc.integer({ min: -900, max: 900 }),
  y: fc.integer({ min: -900, max: 900 }),
});
const places = fc.array(place, { minLength: 25, maxLength: 25 });

// Any design: groups may be empty, and links may loop or go nowhere useful.
const design = fc
  .record({
    parents: fc.array(fc.integer({ min: -2, max: 2 }), { minLength: 1, maxLength: 14 }),
    links: fc.array(fc.tuple(fc.nat(13), fc.nat(13)), { maxLength: 22 }),
    notes: fc.array(fc.integer({ min: -1, max: 2 }), { maxLength: 3 }),
    places,
  })
  .map(({ parents, links, notes, places }) => {
    const nodes = [
      ...[0, 1, 2].map((i) => group(`g${i}`)),
      ...parents.map((parent, i) => card(`c${i}`, parent < 0 ? undefined : `g${parent}`)),
      ...notes.map((parent, i) => note(`n${i}`, 0, 0, parent < 0 ? undefined : `g${parent}`)),
    ];
    const edges = links
      .filter(([a, b]) => a !== b && a < parents.length && b < parents.length)
      .map(([a, b]) => link(`c${a}`, `c${b}`));
    return { nodes: scrambled(nodes, places), edges };
  });

describe("tidyLayout", () => {
  it("never puts anything on top of something else, or outside its group", () => {
    fc.assert(
      fc.property(design, ({ nodes, edges }) => {
        const tidy = tidyLayout(nodes, edges);
        expect(tidy.map((node) => node.id)).toEqual(nodes.map((node) => node.id));
        expect(faultsIn(tidy)).toEqual([]);
      }),
      { numRuns: 150 },
    );
  });

  it("sorts out any template, however scrambled, with all links to the right", () => {
    for (const { nodes, edges } of built) {
      fc.assert(
        fc.property(places, (at) => {
          const tidy = tidyLayout(scrambled(nodes, at), edges);
          const boxes = boxesOf(tidy);
          expect(faultsIn(tidy)).toEqual([]);
          for (const { source, target } of edges) {
            const from = boxes.get(source)!;
            // Room for the arrow, which was missing inside groups.
            expect(boxes.get(target)!.x - from.x - from.width).toBeGreaterThanOrEqual(64);
          }
        }),
        { numRuns: 6 },
      );
    }
  });

  it("leaves a tidy template alone the second time", () => {
    for (const { id, nodes, edges } of built) {
      const once = tidyLayout(nodes, edges);
      expect(tidyLayout(once, edges), id).toEqual(once);
    }
  });

  it("keeps every card on the grid, with a chain in one straight line", () => {
    const nodes = [card("c", "", 900, 40), card("a", "", 300, 500), card("b", "", 10, 260)];
    const boxes = boxesOf(tidyLayout(nodes, [link("a", "b"), link("b", "c")]));
    const [a, b, c] = ["a", "b", "c"].map((id) => boxes.get(id)!);
    expect([b.x - a.x, c.x - b.x]).toEqual([STEP.x, STEP.x]);
    expect([b.y, c.y]).toEqual([a.y, a.y]);
  });

  it("puts what sends to two others halfway between them", () => {
    const nodes = [card("a"), card("b", "", 300, 0), card("c", "", 300, 300)];
    const boxes = boxesOf(tidyLayout(nodes, [link("a", "b"), link("a", "c")]));
    const y = (id: string) => boxes.get(id)!.y;
    expect(y("a")).toBe((y("b") + y("c")) / 2);
    expect(y("c") - y("b")).toBe(STEP.y);
  });

  it("keeps what is above another above it", () => {
    const ids = ["d", "b", "e", "c"];
    const nodes = [card("a"), ...ids.map((id, i) => card(id, "", 400, i * 130))];
    const boxes = boxesOf(tidyLayout(nodes, ids.map((id) => link("a", id))));
    const down = [...ids].sort((a, b) => boxes.get(a)!.y - boxes.get(b)!.y);
    expect(down).toEqual(ids);
  });

  it("uncrosses links", () => {
    const nodes = [
      card("a"),
      card("b", "", 0, 200),
      card("x", "", 300, 0),
      card("y", "", 300, 200),
    ];
    const boxes = boxesOf(tidyLayout(nodes, [link("a", "y"), link("b", "x")]));
    expect(boxes.get("a")!.y).toBe(boxes.get("y")!.y);
    expect(boxes.get("b")!.y).toBe(boxes.get("x")!.y);
  });

  it("leaves the design where it is on the canvas", () => {
    const nodes = [card("a", "", 700, -300), card("b", "", 1000, -280)];
    const [a] = tidyLayout(nodes, [link("a", "b")]);
    expect(a.position).toEqual({ x: 700, y: -300 });
  });

  it("lines free notes up below the design, or above it if they were there", () => {
    const nodes = [card("a"), note("over", 20, 20), note("beside", 500, 0), note("title", 0, -400)];
    const tidy = tidyLayout(nodes, []);
    const boxes = boxesOf(tidy);
    expect(faultsIn(tidy)).toEqual([]);
    expect(boxes.get("over")!.y).toBeGreaterThanOrEqual(104);
    expect(boxes.get("beside")!.y).toBe(boxes.get("over")!.y);
    expect(boxes.get("title")!.y + 100).toBeLessThanOrEqual(0);
  });

  it("does nothing to a canvas with only notes", () => {
    const nodes = [note("n", 5, 5)];
    expect(tidyLayout(nodes, [])).toBe(nodes);
  });

  it("copes with the largest design in a few seconds", () => {
    const nodes = [
      ...Array.from({ length: 20 }, (_, i) => group(`g${i}`)),
      ...Array.from({ length: 480 }, (_, i) =>
        card(`c${i}`, i % 3 ? `g${Math.floor(i / 24)}` : undefined, (i * 37) % 900, (i * 91) % 700),
      ),
    ];
    const edges = Array.from({ length: 479 }, (_, i) =>
      link(`c${Math.max(0, i - (i % 7))}`, `c${i + 1}`),
    );
    const start = performance.now();
    const tidy = tidyLayout(nodes, edges);
    expect(performance.now() - start).toBeLessThan(8000);
    expect(tidy.filter(isArea)).toHaveLength(20);
    expect(tidy.some(isNote)).toBe(false);
    expect(faultsIn(tidy)).toEqual([]);
  }, 15_000);
});
