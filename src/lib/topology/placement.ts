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

// Each of these goes into the group under its centre, or out of the one it left.
export function intoGroups(nodes: AppNode[], ids: ReadonlySet<string>): AppNode[] {
  let changed = false;
  const next = nodes.map((node) => {
    // What moves along with its group stays in it.
    if (!ids.has(node.id) || isGroup(node) || ids.has(node.parentId ?? "")) return node;
    const { x, y, width, height } = boxOf(node, nodes);
    const centre = { x: x + width / 2, y: y + height / 2 };
    const group = nodes.find((item) => isGroup(item) && contains(boxOf(item, nodes), centre));
    if (group?.id === node.parentId) return node;
    changed = true;
    // An extent would stop it from being dragged out of the group again.
    const { parentId, extent, ...rest } = node;
    if (!group) return { ...rest, position: { x, y } };
    const position = { x: x - group.position.x, y: y - group.position.y };
    return { ...rest, parentId: group.id, position };
  });
  if (!changed) return nodes;
  // React Flow needs a group before what is in it.
  return next.sort((a, b) => (a.parentId ? 1 : 0) - (b.parentId ? 1 : 0));
}

// Makes a group large enough for everything in it, to the right and below. What
// lies past it there moves along, so the group never ends up over it.
export function growGroup(nodes: AppNode[], id: string, pad = 20): AppNode[] {
  const group = nodes.find((node) => node.id === id);
  if (!group) return nodes;
  const now = boxOf(group, nodes);
  const inside = nodes.filter((node) => node.parentId === id).map((node) => ({ ...node.position, ...sizeOf(node) }));
  const width = Math.max(now.width, ...inside.map((item) => item.x + item.width + pad));
  const height = Math.max(now.height, ...inside.map((item) => item.y + item.height + pad));
  const by = { x: width - now.width, y: height - now.height };
  if (!by.x && !by.y) return nodes;
  return nodes.map((node) => {
    if (node.id === id) {
      const size = { width, height };
      return {
        ...node,
        ...(node.width && { width }),
        ...(node.height && { height }),
        measured: size,
        style: { ...node.style, ...size },
      };
    }
    const { x, y } = node.position;
    const right = !node.parentId && x >= now.x + now.width ? by.x : 0;
    const down = !node.parentId && y >= now.y + now.height ? by.y : 0;
    return right || down ? { ...node, position: { x: x + right, y: y + down } } : node;
  });
}

// Room for something right before a component, on its row. When there is none, it
// takes that place, and the component moves on with all that comes after it. What
// is above or below it stays, so the links there don't have to go around.
export function placeBefore(nodes: AppNode[], id: string, size: Size, callers: string[] = [], gap = 56) {
  const next = nodes.find((node) => node.id === id)!;
  const step = size.width + gap;
  const { y } = next.position;
  const x = next.position.x - step;
  const free = nodes.every((node) => {
    if (node.parentId !== next.parentId) return true;
    const { width, height } = sizeOf(node);
    const { x: left, y: top } = node.position;
    const apart = left >= x + step || left + width + gap <= x;
    return apart || top >= y + size.height + 24 || top + height + 24 <= y;
  });
  // Links go from left to right, so what calls it has to end before it.
  const left = boxOf(next, nodes).x - step;
  const past = nodes.every((node) => {
    const box = boxOf(node, nodes);
    return !callers.includes(node.id) || box.x + box.width + gap / 2 <= left;
  });
  if (free && past && (!next.parentId || x >= 20)) return { nodes, at: { x, y } };
  const own = sizeOf(next);
  const moves = (node: AppNode) => {
    if (node.parentId !== next.parentId || node.position.x < next.position.x) return false;
    const level = node.position.y < y + own.height && y < node.position.y + sizeOf(node).height;
    return level || node.position.x >= next.position.x + own.width;
  };
  const moved = nodes.map((node) =>
    moves(node) ? { ...node, position: { ...node.position, x: node.position.x + step } } : node,
  );
  return { nodes: next.parentId ? growGroup(moved, next.parentId) : moved, at: next.position };
}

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

// The same on the other side, for what calls a component.
export function spotBefore(before: AppNode, size: Size, nodes: AppNode[], gap = 64): Point {
  const box = boxOf(before, nodes);
  const group = nodes.find((node) => node.id === before.parentId);
  const { x } = group ? boxOf(group, nodes) : box;
  return freeSpot(
    { x: x - size.width - gap, y: box.y },
    size,
    nodes.filter((node) => !node.parentId).map((node) => boxOf(node, nodes)),
  );
}
