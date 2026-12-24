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
