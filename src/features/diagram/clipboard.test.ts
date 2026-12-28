import { beforeEach, describe, expect, it, vi } from "vitest";
import { componentCatalog } from "@/lib/catalog/components";
import { MAX_NODES } from "@/lib/topology/limits";
import { boxOf } from "@/lib/topology/placement";
import { createClipboard } from "./clipboard";
import { createTopologyStore } from "./store/topology-store";

const size = { width: 176, height: 104 };
const redis = componentCatalog.find((item) => item.id === "redis")!;

function workspace() {
  const store = createTopologyStore();
  const get = store.getState;
  const show = vi.fn((ids: string[]) => get().select(ids));
  const start = vi.fn((nodes, edges) => void get().insertTopology(nodes, edges));
  const board = createClipboard(store, { middle: () => ({ x: 0, y: 0 }), show, start });
  const measure = () =>
    store.setState({
      nodes: get().nodes.map((node) => (node.type === "component" ? { ...node, measured: size } : node)),
    });
  const add = (x: number, y: number) => {
    const id = get().addComponent(redis, { size, at: { x, y } });
    measure();
    return id;
  };
  const box = (id: string) => boxOf(get().nodes.find((node) => node.id === id)!, get().nodes);
  const steps = () => store.temporal.getState().pastStates.length;
  return { store, get, board, add, box, steps, show, start };
}

// What the browser hands to a page with the keys.
const clipboard = () => {
  let text = "";
  const data = { setData: (_: string, value: string) => void (text = value) } as unknown as DataTransfer;
  return { data, text: () => text };
};

let from: ReturnType<typeof workspace>;
let a: string, b: string, c: string;
beforeEach(() => {
  from = workspace();
  a = from.add(0, 0);
  b = from.add(240, 0);
  c = from.add(480, 0);
  from.get().onConnect({ source: a, target: b, sourceHandle: null, targetHandle: null });
  from.get().onConnect({ source: b, target: c, sourceHandle: null, targetHandle: null });
});

describe("copying from one design to another", () => {
  it("takes the links between what is selected, and no others", () => {
    from.get().updateNodeConfig(a, { capacity: 1234 });
    from.get().select([a, b]);
    const { data, text } = clipboard();
    expect(from.board.copy(data)).toBe(true);

    const to = workspace();
    to.board.paste(text());
    expect(to.start).toHaveBeenCalledOnce();
    expect(to.get().nodes).toHaveLength(2);
    expect(to.get().nodes[0].data).toMatchObject({ capacity: 1234 });
    expect(to.get().edges).toHaveLength(1);
  });

  it("takes a group with what is in it, and lets go of one that stays behind", () => {
    const group = from.get().addGroup({ around: [a, b] });
    from.get().select([group]);
    const whole = clipboard();
    from.board.copy(whole.data);
    const to = workspace();
    to.board.paste(whole.text());
    expect(to.get().nodes.map((node) => node.type)).toEqual(["group-container", "component", "component"]);
    expect(to.get().nodes[1].parentId).toBe(to.get().nodes[0].id);

    from.get().select([b]);
    const one = clipboard();
    from.board.copy(one.data);
    const other = workspace();
    other.board.paste(one.text());
    expect(other.get().nodes[0].parentId).toBeUndefined();
  });

  it("does nothing without a selection", () => {
    from.get().select([]);
    const { data, text } = clipboard();
    expect(from.board.copy(data)).toBe(false);
    expect(from.board.cut(data)).toBe(false);
    expect(text()).toBe("");
  });
});

describe("pasting", () => {
  it("lands at the point, on nothing else, as one step to undo", () => {
    from.get().select([a]);
    const { data, text } = clipboard();
    from.board.copy(data);
    const steps = from.steps();
    from.board.paste(text(), { x: 88, y: 52 });
    const [first] = from.show.mock.lastCall![0];
    expect(from.box(first)).toMatchObject({ x: 0, y: 128 });
    expect(from.steps()).toBe(steps + 1);
    from.board.paste(text(), { x: 88, y: 52 });
    const [second] = from.show.mock.lastCall![0];
    expect(from.box(second)).toMatchObject({ x: 0, y: 256 });
  });

  it("goes into the group it is dropped on", () => {
    const group = from.get().addGroup({ at: { x: 1000, y: 1000 } });
    from.get().select([a]);
    const { data, text } = clipboard();
    from.board.copy(data);
    from.board.paste(text(), { x: 1160, y: 1110 });
    const [id] = from.show.mock.lastCall![0];
    expect(from.get().nodes.find((node) => node.id === id)).toMatchObject({
      parentId: group,
      position: { x: 72, y: 58 },
    });
  });

  it.each([
    ["words", "Just some words", /isn't from a design/],
    ["another program's data", '{"cells": []}', /doesn't look like/],
    ["a component nobody knows", '{"nodes":[{"id":"x","type":"component","position":{"x":0,"y":0},"data":{"componentId":"nope"}}],"edges":[]}', /Unknown component/],
    ["a design with nothing in it", '{"nodes":[],"edges":[]}', /isn't from a design/],
    ["far too much text", `{"a":"${"x".repeat(4_000_001)}"}`, /isn't from a design/],
  ])("refuses %s, and says so", (_, text, reason) => {
    const { nodes } = from.get();
    from.board.paste(text);
    expect(from.get().nodes).toBe(nodes);
    expect(from.get().message?.text).toMatch(reason);
  });

  it("refuses more than a design can have", () => {
    from.get().select([a, b, c]);
    const { data, text } = clipboard();
    from.board.copy(data);
    const [node] = from.get().nodes;
    from.store.setState({
      nodes: Array.from({ length: MAX_NODES - 2 }, (_, i) => ({ ...node, id: `redis-${i + 100}` })),
    });
    from.board.paste(text());
    expect(from.get().nodes).toHaveLength(MAX_NODES - 2);
    expect(from.get().message?.text).toContain("up to 500");
  });
});

describe("cutting", () => {
  it("takes a group with what is in it, as one step to undo", () => {
    const group = from.get().addGroup({ around: [a, b] });
    from.get().select([group]);
    const steps = from.steps();
    const { data, text } = clipboard();
    expect(from.board.cut(data)).toBe(true);
    expect(from.get().nodes.map((node) => node.id)).toEqual([c]);
    expect(from.get().edges).toHaveLength(0);
    expect(from.steps()).toBe(steps + 1);
    expect(JSON.parse(text()).nodes).toHaveLength(3);
    from.store.temporal.getState().undo();
    expect(from.get().nodes).toHaveLength(4);
  });
});

describe("copies in the same design", () => {
  it("keep their links and are one step to undo", () => {
    const steps = from.steps();
    const copies = from.get().copyNodes([a, b], { x: 32, y: 32 });
    expect(from.get().nodes).toHaveLength(5);
    expect(from.box(copies.get(b)!)).toMatchObject({ x: 272, y: 32 });
    expect(from.get().edges.at(-1)).toMatchObject({ source: copies.get(a), target: copies.get(b) });
    expect(from.steps()).toBe(steps + 1);
  });

  it("stay in the group of the original, and a copied group brings its own", () => {
    const group = from.get().addGroup({ around: [a] });
    const one = from.get().copyNodes([a], { x: 32, y: 32 }).get(a);
    expect(from.get().nodes.find((node) => node.id === one)?.parentId).toBe(group);
    const all = from.get().copyNodes([group], { x: 0, y: 400 });
    expect(from.get().nodes.find((node) => node.id === all.get(a))?.parentId).toBe(all.get(group));
    expect(from.box(all.get(a)!)).toMatchObject({ x: 0, y: 400 });
  });

  it("don't suggest again what the original does", () => {
    const store = createTopologyStore({
      nodes: [{ id: "note-1", type: "note", position: { x: 0, y: 0 }, data: { text: "Hi", color: "#fff", tries: "three-tier-web-app", tried: [0] } }],
      edges: [],
    });
    const copy = store.getState().copyNodes(["note-1"], { x: 0, y: 0 }).get("note-1");
    const data = store.getState().nodes.find((node) => node.id === copy)!.data;
    expect(data).toMatchObject({ text: "Hi", tries: "none" });
    expect(data).not.toHaveProperty("tried");
  });
});

it("moving several at once is one step, and leaves a group like a drag does", () => {
  const group = from.get().addGroup({ around: [a, b] });
  const steps = from.steps();
  from.get().moveNodes(new Map([[a, { x: 0, y: 900 }], [c, { x: 480, y: 0 }]]));
  expect(from.box(a)).toMatchObject({ x: 0, y: 900 });
  expect(from.get().nodes.find((node) => node.id === a)?.parentId).toBeUndefined();
  expect(from.get().nodes.find((node) => node.id === b)?.parentId).toBe(group);
  expect(from.steps()).toBe(steps + 1);
  from.get().moveNodes(new Map([[c, { x: 480, y: 0 }]]));
  expect(from.steps()).toBe(steps + 1);
});

it("a group makes room for what is arranged in it", () => {
  const group = from.get().addGroup({ around: [a, b] });
  const before = from.box(group);
  from.get().moveNodes(new Map([[a, { x: 0, y: 0 }], [b, { x: 480, y: 0 }]]));
  // What was beside it moves as much as it grew.
  expect(from.box(c).x).toBe(480 + 700 - before.width);
  expect(from.get().nodes.find((node) => node.id === b)?.parentId).toBe(group);
  expect(from.box(group)).toMatchObject({ x: before.x, width: 24 + 480 + 176 + 20, height: before.height });
});
