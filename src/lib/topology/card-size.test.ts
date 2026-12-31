import { describe, expect, it } from "vitest";
import { buildTemplate, templates } from "@/lib/catalog/templates";
import { cardSize, makeRoom } from "./card-size";
import { parseTopology, serializeTopology, validateTopology } from "./io";
import { isPart } from "./kinds";
import type { AppNode, TopologyNodeData } from "./types";

const card = (id: string, x: number, y: number, extra: object = {}): AppNode => ({
  id,
  type: "component",
  position: { x, y },
  data: { componentId: "redis", label: id, category: "cache" },
  ...extra,
});
const client = (id: string, x: number, y: number): AppNode => ({
  id,
  type: "component",
  position: { x, y },
  data: { componentId: "client", label: id, category: "client" },
});
const group = (id: string, height: number): AppNode => ({
  id,
  type: "group-container",
  position: { x: 100, y: 100 },
  style: { width: 208, height },
  data: { label: id, color: "#000" },
});
const at = (nodes: AppNode[], id: string) => nodes.find((node) => node.id === id)!;
const middle = (node: AppNode) =>
  node.position.y + cardSize(node.data as TopologyNodeData).height / 2;

describe("makeRoom", () => {
  it("moves cards apart that were placed for the old size", () => {
    const [a, b, c] = makeRoom([card("a", 0, 0), card("b", 0, 110), card("c", 200, 0)]);
    expect(b.position.y - a.position.y).toBeGreaterThanOrEqual(104 + 20);
    expect(c.position.x - a.position.x).toBeGreaterThanOrEqual(176 + 40);
  });

  it("keeps a card inside a group that was only just tall enough", () => {
    const nodes = makeRoom([group("g", 163), card("a", 24, 48, { parentId: "g" })]);
    const { width, height } = at(nodes, "g").style as { width: number; height: number };
    const { x, y } = at(nodes, "a").position;
    expect(x + 176).toBeLessThan(width);
    expect(y + 104).toBeLessThan(height);
  });

  it("keeps a group's name readable", () => {
    const old = [group("g", 130), card("a", 24, 28, { parentId: "g" })];
    const nodes = makeRoom(old);
    expect(at(nodes, "a").position.y).toBe(44);
    // The card stays where it was, and the group reaches as far down.
    expect(at(nodes, "g").position.y + 44).toBeCloseTo((100 + 28) * (104 / 91));
  });

  it("keeps a straight link straight", () => {
    // The old traffic card was 46 high and the others 91.
    const nodes = makeRoom([client("c", 0, 22.5), card("a", 170, 0), card("b", 170, 100)]);
    expect(middle(at(nodes, "c"))).toBeCloseTo(middle(at(nodes, "a")));
  });

  it("straightens an old link even when there was room", () => {
    const nodes = makeRoom([client("c", 0, 26), card("a", 400, 0)]);
    expect(middle(at(nodes, "c"))).toBe(middle(at(nodes, "a")));
  });

  it("leaves a diagram alone that has room already", () => {
    const nodes = [card("a", 0, 0), card("b", 0, 184), card("c", 240, 0)];
    expect(makeRoom(nodes)).toBe(nodes);
  });

  it("leaves cards alone that were put close together at today's size", () => {
    const saved = validateTopology({
      nodes: [card("a", 0, 0), card("b", 0, 106)],
      edges: [],
    }).nodes;
    expect(makeRoom(saved)).toBe(saved);
    const { nodes } = parseTopology(serializeTopology([card("a", 0, 0), card("b", 0, 106)], []));
    expect(nodes.map((node) => node.position.y)).toEqual([0, 106]);
  });

  it("makes room in a file from before the redesign, whatever size it claims", () => {
    const file = { nodes: [card("a", 0, 0), card("b", 0, 95)], edges: [] };
    const { nodes } = parseTopology(JSON.stringify(file));
    expect(nodes[1].position.y).toBeGreaterThan(104);
    const wide = card("a", 0, 0, { width: 3000, height: 9 });
    expect(validateTopology({ nodes: [wide], edges: [] }).nodes[0]).toMatchObject({
      width: 176,
      height: 104,
    });
  });

  it.each(templates.map((item) => [item.name, item] as const))("leaves %s alone", (_, item) => {
    let n = 0;
    const built = buildTemplate(item, () => ++n, { x: 0, y: 0 });
    const nodes = built.nodes as AppNode[];
    expect(nodes.some(isPart)).toBe(true);
    expect(makeRoom(nodes)).toBe(nodes);
  });
});
