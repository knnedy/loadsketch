import { describe, expect, it } from "vitest";
import { buildTemplate, templates } from "@/lib/catalog/templates";
import { groupColorPalette } from "@/lib/catalog/group-colors";
import { NOTE_COLOR } from "@/lib/catalog/note-colors";
import { cardSize } from "./card-size";
import { isPart } from "./kinds";
import { MAX_LABEL_LENGTH, MAX_NOTE_LENGTH } from "./limits";
import { prepareSave, validateTopology } from "./io";
import type { AppNode } from "./types";
import { markersForDirection } from "./markers";

const component = (id: string, extra: object = {}, data: object = {}) => ({
  id,
  type: "component",
  position: { x: 10, y: 20 },
  data: {
    componentId: "postgresql",
    label: "Orders",
    category: "database",
    ...data,
  },
  ...extra,
});

const group = (id: string, extra: object = {}, data: object = {}) => ({
  id,
  type: "group-container",
  position: { x: 0, y: 0 },
  style: { width: 320, height: 220 },
  data: { label: "Data", color: groupColorPalette[0], ...data },
  zIndex: -1,
  ...extra,
});

const note = (id: string, data: object = {}) => ({
  id,
  type: "note",
  position: { x: 0, y: 0 },
  style: { width: 200, height: 140 },
  data: { text: "hello", color: groupColorPalette[1], ...data },
});

const edge = (extra: object = {}, data: object = {}) => ({
  id: "e",
  source: "a",
  target: "b",
  type: "component",
  data: { style: "sync", direction: "forward", ...data },
  ...extra,
});

const byId = <T extends { id: string }>(items: T[]) =>
  [...items].sort((a, b) => a.id.localeCompare(b.id));

const nodesOf = (...nodes: unknown[]) =>
  validateTopology({ nodes, edges: [] }).nodes;
const edgeOf = (value: unknown) =>
  validateTopology({
    nodes: [component("a"), component("b")],
    edges: [value],
  }).edges[0];

describe("validateTopology keeps what the app writes", () => {
  it.each(templates.map((template) => [template.id, template] as const))(
    "keeps the %s template unchanged",
    (_, template) => {
      const counts = { node: 0, group: 0, note: 0 };
      const built = buildTemplate(template, (kind) => ++counts[kind], {
        x: 0,
        y: 0,
      });
      const edges = built.edges.map((item) => ({
        ...item,
        markerEnd: markersForDirection("forward").markerEnd,
      }));
      const saved = validateTopology({ nodes: built.nodes, edges });
      // Children are moved after their groups, so order is not compared.
      // A save also says how large its cards were.
      const sized = (built.nodes as AppNode[]).map((node) =>
        isPart(node) ? { ...node, ...cardSize(node.data) } : node,
      );
      expect(byId(saved.nodes)).toEqual(byId(sized));
      expect(saved.edges).toEqual(edges);
    },
  );

  it("keeps a resized node's width and height", () => {
    const [saved] = nodesOf(group("g", { width: 400, height: 300 }));
    expect(saved).toMatchObject({ width: 400, height: 300 });
  });
});

describe("validateTopology drops what the app does not write", () => {
  it("removes unknown fields from nodes, styles and data", () => {
    const [saved] = nodesOf(
      group(
        "g",
        { className: "x", style: { width: 1, background: "url(//x)" } },
        { html: "<b>" },
      ),
    );
    expect(saved).toEqual({
      ...group("g"),
      style: { width: 1 },
    });
  });

  it("removes unknown fields from edges", () => {
    expect(
      edgeOf(edge({ animated: true, style: { stroke: "red" } }, { evil: 1 })),
    ).toEqual(edge(markersFor("forward")));
  });

  it("takes the category from the catalog", () => {
    const [saved] = nodesOf(component("a", {}, { category: "x); color:red" }));
    expect(saved.data.category).toBe("database");
  });

  it("replaces a color that is not a plain hex value", () => {
    const [saved] = nodesOf(note("n", { color: "url(https://example.com)" }));
    expect(saved.data.color).toBe(NOTE_COLOR);
  });

  it("keeps the text colour of a note only when there is such a colour", () => {
    const [known, unknown] = nodesOf(note("a", { ink: "blue" }), note("b", { ink: "x;color:red" }));
    expect(known.data.ink).toBe("blue");
    expect(unknown.data).not.toHaveProperty("ink");
  });

  it("falls back when text or edge settings have the wrong type", () => {
    const [a, n] = nodesOf(
      component("a", {}, { label: { x: 1 } }),
      note("n", { text: 5 }),
    );
    expect(a.data.label).toBe("PostgreSQL");
    expect(n.data.text).toBe("");
    expect(edgeOf(edge({}, { style: "x", direction: 4, label: [] }))).toEqual(
      edge(markersFor("forward")),
    );
  });

  it("clips long labels", () => {
    const [saved] = nodesOf(component("a", {}, { label: "x".repeat(5000) }));
    expect(saved.data.label).toHaveLength(MAX_LABEL_LENGTH);
  });
});

describe("validateTopology rejects", () => {
  it("a note that is too long, rather than cutting it", () => {
    expect(() =>
      nodesOf(note("n", { text: "x".repeat(MAX_NOTE_LENGTH + 1) })),
    ).toThrow(/note is too long/i);
  });

  it.each(["", "constructor", "__proto__", "x".repeat(201)])(
    "the id %j",
    (id) => {
      expect(() => nodesOf(component(id))).toThrow(/malformed node/);
      expect(() => edgeOf(edge({ id }))).toThrow(/malformed edge/);
    },
  );

  it("groups inside groups, which could form a loop", () => {
    expect(() =>
      nodesOf(group("g", { parentId: "h" }), group("h", { parentId: "g" })),
    ).toThrow(/inside another group/);
  });

  it("a parent that is not a string", () => {
    expect(() => nodesOf(component("a", { parentId: { id: "g" } }))).toThrow(
      /missing group/,
    );
  });
});

describe("prepareSave", () => {
  const notes = (count: number, text: string) =>
    Array.from({ length: count }, (_, i) =>
      note(`note-${i}`, { text }),
    ) as unknown as AppNode[];

  it("accepts the largest diagram of components and connections", () => {
    const nodes = Array.from({ length: 500 }, (_, i) =>
      component(`postgresql-${i}`),
    ) as unknown as AppNode[];
    const edges = Array.from({ length: 1000 }, (_, i) =>
      edge({
        id: `edge-postgresql-${i % 500}-postgresql-${(i * 7) % 500}-${i}`,
        source: `postgresql-${i % 500}`,
        target: `postgresql-${(i * 7) % 500}`,
      }),
    );
    expect(prepareSave(nodes, edges as never).ok).toBe(true);
  });

  it("refuses a diagram over the request limit, counted in bytes", () => {
    expect(prepareSave(notes(60, "x".repeat(15_000)), []).ok).toBe(true);
    expect(prepareSave(notes(60, "é".repeat(15_000)), [])).toEqual({
      ok: false,
      message: expect.stringMatching(/too large to save/),
    });
  });

  it("passes on the reason a diagram is invalid", () => {
    const long = notes(1, "x".repeat(MAX_NOTE_LENGTH + 1));
    expect(prepareSave(long, [])).toEqual({
      ok: false,
      message: expect.stringMatching(/note is too long/i),
    });
  });
});

function markersFor(direction: "forward") {
  return { markerEnd: markersForDirection(direction).markerEnd };
}
