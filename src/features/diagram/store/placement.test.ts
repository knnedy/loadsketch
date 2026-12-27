import { describe, expect, it } from "vitest";
import { componentCatalog } from "@/lib/catalog/components";
import { boxOf } from "@/lib/topology/placement";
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
