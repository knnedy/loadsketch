import { describe, expect, it } from "vitest";
import { componentCatalog } from "@/lib/catalog/components";
import { boxOf } from "@/lib/topology/placement";
import { followedIn } from "./followed";
import { createTopologyStore } from "./topology-store";

const size = { width: 176, height: 104 };
const redis = componentCatalog.find((item) => item.id === "redis")!;

function start() {
  const store = createTopologyStore();
  const get = store.getState;
  const box = (id: string) =>
    boxOf(get().nodes.find((node) => node.id === id)!, get().nodes);
  const first = get().addComponent(redis, { size, at: { x: 0, y: 0 } });
  // React Flow reports sizes once it has drawn a node.
  const measure = () =>
    store.setState({
      nodes: get().nodes.map((node) =>
        node.type === "component" ? { ...node, measured: size } : node,
      ),
    });
  measure();
  return { store, get, box, first, measure };
}

describe("placing something new", () => {
  it("goes to the right of what it follows, connected, in one undo step", () => {
    const { store, get, box, first } = start();
    const id = get().addComponent(redis, { size, after: first });
    expect(box(id)).toMatchObject({ x: size.width + 64, y: 0 });
    expect(get().edges).toMatchObject([{ source: first, target: id }]);
    store.temporal.getState().undo();
    expect(get().nodes).toHaveLength(1);
    expect(get().edges).toHaveLength(0);
  });

  it("takes back only the link when nobody asked for it", () => {
    const { store, get, box, first } = start();
    const id = get().addComponent(redis, { size, after: first, guessed: true });
    expect(get().edges).toMatchObject([{ source: first, target: id }]);
    store.temporal.getState().undo();
    expect(get().edges).toHaveLength(0);
    expect(box(id)).toMatchObject({ x: size.width + 64, y: 0 });
    store.temporal.getState().undo();
    expect(get().nodes).toHaveLength(1);
  });

  it("follows the one that is selected, or else the one added last", () => {
    const { store, get, first } = start();
    const second = get().addComponent(redis, { size, after: first });
    expect(followedIn(get())).toBeUndefined();
    store.setState({ last: second });
    expect(followedIn(get())).toBe(second);
    get().select([first]);
    expect(followedIn(get())).toBe(first);
    get().select([first, second]);
    expect(followedIn(get())).toBeUndefined();
    get().select([]);
    store.setState({ nodes: get().nodes.filter((node) => node.id !== second) });
    expect(followedIn(get())).toBeUndefined();
  });

  it("never lands on something else", () => {
    const { get, box, first, measure } = start();
    const one = get().addComponent(redis, { size, after: first });
    measure();
    const two = get().addComponent(redis, { size, after: first });
    expect(box(two).y).toBeGreaterThanOrEqual(box(one).y + size.height);
  });

  it("joins the group it is dropped in", () => {
    const { get, box } = start();
    const group = get().addGroup({ at: { x: 1000, y: 1000 } });
    const id = get().addComponent(redis, { size, at: { x: 1040, y: 1050 } });
    expect(get().nodes.find((node) => node.id === id)?.parentId).toBe(group);
    expect(box(id)).toMatchObject({ x: 1040, y: 1050 });
  });

  it("goes past the group, not into it, when it follows something inside", () => {
    const { get, box, first } = start();
    const group = get().addGroup({ around: [first] });
    const id = get().addComponent(redis, { size, after: first });
    expect(box(id).x).toBeGreaterThan(box(group).x + box(group).width);
  });
});

describe("grouping", () => {
  it("draws the group around the nodes without moving them", () => {
    const { get, box, first, measure } = start();
    const second = get().addComponent(redis, { size, after: first });
    measure();
    const before = [box(first), box(second)];
    const group = get().addGroup({ around: [first, second] });
    expect([box(first), box(second)]).toEqual(before);
    const outer = box(group);
    for (const inner of before) {
      expect(inner.x).toBeGreaterThan(outer.x);
      expect(inner.x + inner.width).toBeLessThan(outer.x + outer.width);
      expect(inner.y + inner.height).toBeLessThan(outer.y + outer.height);
    }
    expect(get().nodes[0].id).toBe(group);
  });

  it("can be dragged out of the group it was dropped in", () => {
    const { get, first } = start();
    const group = get().addGroup({ at: { x: 1000, y: 1000 } });
    const find = () => get().nodes.find((node) => node.id === first);
    get().reparentNode(first, group, { x: 1040, y: 1050 });
    expect(find()).toMatchObject({ parentId: group });
    expect(find()).not.toHaveProperty("extent");
    get().reparentNode(first, null, { x: 0, y: 0 });
    expect(find()?.parentId).toBeUndefined();
  });
});

describe("putting something before a component", () => {
  const before = (x: number) => {
    const all = start();
    const db = all.get().addComponent(redis, { size, at: { x, y: 0 } });
    const after = all.get().addComponent(redis, { size, at: { x: x + 300, y: 0 } });
    all.measure();
    all.get().onConnect({ source: all.first, target: db, sourceHandle: null, targetHandle: null });
    const link = all.get().edges[0].id;
    const id = all.get().putBefore(redis, db, [link], size, { hitRatio: 0.5 });
    return { ...all, db, after, link, id };
  };

  it("uses the room there is, and takes over the links, in one undo step", () => {
    const { store, get, box, first, db, link, id } = before(600);
    expect(box(db).x).toBe(600);
    expect(box(id)).toMatchObject({ x: 600 - size.width - 56, y: 0 });
    expect(get().edges).toMatchObject([{ id: link, source: first, target: id }, { source: id, target: db }]);
    expect(get().nodes.find((node) => node.id === id)!.data).toMatchObject({ componentId: "redis", hitRatio: 0.5 });
    store.temporal.getState().undo();
    expect(get().nodes).toHaveLength(3);
    expect(get().edges).toMatchObject([{ id: link, target: db }]);
  });

  it("doesn't go under what calls it, where the link would have to run back", () => {
    const { get, box, first, measure } = start();
    const db = get().addComponent(redis, { size, at: { x: 240, y: 200 } });
    measure();
    get().onConnect({ source: first, target: db, sourceHandle: null, targetHandle: null });
    const id = get().putBefore(redis, db, [get().edges[0].id], size, {});
    expect(box(id)).toMatchObject({ x: 240, y: 200 });
    expect(box(db).x).toBe(240 + size.width + 56);
  });

  it("leaves what is above or below it where it is", () => {
    const { get, box, first, measure } = start();
    const db = get().addComponent(redis, { size, at: { x: 240, y: 0 } });
    const below = get().addComponent(redis, { size, at: { x: 240, y: 200 } });
    const further = get().addComponent(redis, { size, at: { x: 540, y: 200 } });
    measure();
    get().onConnect({ source: first, target: db, sourceHandle: null, targetHandle: null });
    const id = get().putBefore(redis, db, [get().edges[0].id], size, {});
    expect(box(id)).toMatchObject({ x: 240, y: 0 });
    expect(box(db).x).toBe(240 + size.width + 56);
    expect(box(below)).toMatchObject({ x: 240, y: 200 });
    expect(box(further).x).toBe(540 + size.width + 56);
  });

  it("makes room when there is none, and moves what comes after along", () => {
    const { box, first, db, after, id } = before(240);
    expect(box(first).x).toBe(0);
    expect(box(id).x).toBe(240);
    expect(box(db).x).toBe(240 + size.width + 56);
    expect(box(after).x).toBe(540 + size.width + 56);
  });

  it("stays in the same group, which grows", () => {
    const { get, box, measure } = start();
    const db = get().addComponent(redis, { size, at: { x: 400, y: 0 } });
    measure();
    const group = get().addGroup({ around: [db], at: { x: 0, y: 0 } });
    const wide = box(group).width;
    const id = get().putBefore(redis, db, [], size, {});
    expect(get().nodes.find((node) => node.id === id)!.parentId).toBe(group);
    expect(box(group).width).toBeGreaterThan(wide + size.width);
    expect(box(db).x + size.width).toBeLessThanOrEqual(box(group).x + box(group).width);
  });
});
