import type { AppNode } from "./types";

export interface Point {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}
export type Box = Point & Size;

export const isGroup = (node: AppNode) => node.type === "group-container";

const FALLBACK: Size = { width: 160, height: 70 };

export function sizeOf(node: AppNode): Size {
  const pick = (side: "width" | "height") => {
    const styled = node.style?.[side];
    return (
      node.measured?.[side] ??
      node[side] ??
      (typeof styled === "number" ? styled : FALLBACK[side])
    );
  };
  return { width: pick("width"), height: pick("height") };
}

// A node inside a group is positioned from the group's corner.
export function boxOf(node: AppNode, nodes: AppNode[]): Box {
  const parent = node.parentId
    ? nodes.find((item) => item.id === node.parentId)
    : undefined;
  return {
    x: node.position.x + (parent?.position.x ?? 0),
    y: node.position.y + (parent?.position.y ?? 0),
    ...sizeOf(node),
  };
}

export function boundsOf(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  };
}

export const contains = (box: Box, { x, y }: Point) =>
  x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;

// The first place at or below `from` that keeps `margin` from everything.
export function freeSpot(from: Point, size: Size, taken: Box[], margin = 24) {
  let { y } = from;
  for (let moved = true; moved; ) {
    moved = false;
    for (const box of taken) {
      const hits =
        from.x < box.x + box.width + margin &&
        box.x < from.x + size.width + margin &&
        y < box.y + box.height + margin &&
        box.y < y + size.height + margin;
      if (!hits) continue;
      y = box.y + box.height + margin;
      moved = true;
    }
  }
  return { x: from.x, y };
}

// The bar over a selected group, which would cover what is right above it.
const GROUP_BAR = 56;

// Where something goes when it leaves its group: straight out of the nearest
// side, and on until nothing is in the way.
export function spotOutside(node: AppNode, nodes: AppNode[], margin = 24): Point {
  const from = boxOf(node, nodes);
  const group = nodes.find((item) => item.id === node.parentId);
  if (!group) return { x: from.x, y: from.y };
  const taken = nodes
    .filter((item) => !item.parentId)
    .map((item) => boxOf(item, nodes));
  const { width, height } = from;
  const past = {
    down: (box: Box) => ({ x: from.x, y: box.y + box.height + margin }),
    up: (box: Box) => ({ x: from.x, y: box.y - height - margin }),
    right: (box: Box) => ({ x: box.x + box.width + margin, y: from.y }),
    left: (box: Box) => ({ x: box.x - width - margin, y: from.y }),
  };
  const spots = Object.values(past).map((beyond) => {
    const area = boxOf(group, nodes);
    let spot = beyond({ ...area, y: area.y - GROUP_BAR, height: area.height + GROUP_BAR });
    // Each step passes one more box for good, so this ends.
    for (let hit: Box | undefined; ; spot = beyond(hit)) {
      const { x, y } = spot;
      hit = taken.find(
        (box) =>
          x < box.x + box.width + margin &&
          box.x < x + width + margin &&
          y < box.y + box.height + margin &&
          box.y < y + height + margin,
      );
      if (!hit) return spot;
    }
  });
  const distance = ({ x, y }: Point) => Math.abs(x - from.x) + Math.abs(y - from.y);
  return spots.reduce((best, spot) => (distance(spot) < distance(best) ? spot : best));
}

// Where a new component goes: level with the one it follows, to its right.
// Groups are kept clear, so nothing looks like it is inside one when it isn't.
export function spotAfter(
  after: AppNode,
  size: Size,
  nodes: AppNode[],
  gap = 64,
): Point {
  const box = boxOf(after, nodes);
  const group = nodes.find((node) => node.id === after.parentId);
  const edge = group ? boxOf(group, nodes) : box;
  return freeSpot(
    { x: edge.x + edge.width + gap, y: box.y },
    size,
    nodes.filter((node) => !node.parentId).map((node) => boxOf(node, nodes)),
  );
}
