import { CARD, cardOf, CLIENT, isPart, lookOf } from "./kinds";
import { boxOf, isGroup, type Box, type Size } from "./placement";
import type { AppNode, TopologyNodeData } from "./types";

// What cards measured before the redesign, when saves didn't say.
const OLD_CARD: Size = { width: 160, height: 91 };
const OLD_CLIENT: Size = { width: 110, height: 46 };
const GROWN = {
  x: CARD.width / OLD_CARD.width,
  y: CARD.height / OLD_CARD.height,
};
const GAP = 24;
// The row a group's name is in, which was lower before.
const TITLE = 44;
const NEARLY = 6;

export const cardSize = (data: TopologyNodeData): Size => cardOf(lookOf(data).preset);

const tooClose = (a: Box, b: Box) =>
  a.x < b.x + b.width + GAP &&
  b.x < a.x + a.width + GAP &&
  a.y < b.y + b.height + GAP &&
  b.y < a.y + a.height + GAP;

const inside = (box: Box, group: Size) =>
  box.x >= 0 &&
  box.y >= 0 &&
  box.x + box.width <= group.width &&
  box.y + box.height <= group.height;

// Saves from before the redesign look different. Traffic was a lower card, so it
// never started level with the next one. Without traffic, only a lack of room tells.
function isOld(nodes: AppNode[]): boolean {
  const groups = new Map(
    nodes.filter(isGroup).map((group) => [group.id, boxOf(group, nodes)]),
  );
  const cards: Box[] = [];
  const traffic: number[] = [];
  const others = new Set<number>();
  let sticksOut = false;
  for (const node of nodes) {
    if (!isPart(node)) continue;
    const size = cardSize(node.data);
    const group = node.parentId ? groups.get(node.parentId) : undefined;
    if (group && !inside({ ...node.position, ...size }, group)) sticksOut = true;
    const x = node.position.x + (group?.x ?? 0);
    const y = node.position.y + (group?.y ?? 0);
    cards.push({ x, y, ...size });
    if (size.width === CLIENT.width) traffic.push(y);
    else others.add(Math.round(y));
  }
  if (traffic.length && others.size) {
    return !traffic.some((y) => others.has(Math.round(y)));
  }
  if (sticksOut) return true;
  // From left to right, so each card only meets the ones next to it.
  cards.sort((a, b) => a.x - b.x);
  return cards.some((card, i) => {
    for (let j = i + 1; j < cards.length; j++) {
      if (cards[j].x >= card.x + card.width + GAP) return false;
      if (tooClose(card, cards[j])) return true;
    }
    return false;
  });
}

function spread(node: AppNode): AppNode {
  const { x, y } = node.position;
  if (isPart(node)) {
    // By its middle, so links that were straight stay straight.
    const now = cardSize(node.data);
    const old = now.width === CLIENT.width ? OLD_CLIENT : OLD_CARD;
    return {
      ...node,
      position: {
        x: (x + old.width / 2) * GROWN.x - now.width / 2,
        y: (y + old.height / 2) * GROWN.y - now.height / 2,
      },
    };
  }
  const position = { x: x * GROWN.x, y: y * GROWN.y };
  if (!isGroup(node)) return { ...node, position };
  const { width, height } = boxOf(node, []);
  const size = { width: width * GROWN.x, height: height * GROWN.y };
  return {
    ...node,
    position,
    ...(node.width && { width: size.width }),
    ...(node.height && { height: size.height }),
    style: { ...node.style, ...size },
  };
}

// A group grows upwards when a card would cover its name.
function clearTitles(nodes: AppNode[]): AppNode[] {
  const short = new Map<string, number>();
  for (const { parentId, position } of nodes) {
    if (!parentId || position.y >= TITLE) continue;
    short.set(parentId, Math.max(short.get(parentId) ?? 0, TITLE - position.y));
  }
  return nodes.map((node) => {
    const { x, y } = node.position;
    const down = short.get(node.parentId ?? "") ?? 0;
    const up = short.get(node.id) ?? 0;
    if (!down && !up) return node;
    const height = boxOf(node, []).height + up;
    return {
      ...node,
      position: { x, y: y + down - up },
      ...(up > 0 && {
        ...(node.height && { height }),
        style: { ...node.style, height },
      }),
    };
  });
}

// Traffic that was nearly level with a card is now exactly level.
function levelTraffic(nodes: AppNode[]): AppNode[] {
  const isTraffic = (node: AppNode) =>
    isPart(node) && cardSize(node.data).width === CLIENT.width;
  const tops = nodes
    .filter((node) => isPart(node) && !isTraffic(node))
    .map((node) => boxOf(node, nodes).y);
  return nodes.map((node) => {
    if (node.parentId || !isTraffic(node)) return node;
    const { x, y } = node.position;
    const level = tops.find((top) => Math.abs(top - y) <= NEARLY);
    return level === undefined ? node : { ...node, position: { x, y: level } };
  });
}

// Cards grew in the redesign. A diagram saved before it gets distances that
// grew as much. Saves now keep the size, so this happens only once.
export function makeRoom(nodes: AppNode[], saved: unknown = nodes): AppNode[] {
  const sized = (node: { type?: unknown; width?: unknown }) =>
    node.type === "component" && node.width !== undefined;
  if ((saved as AppNode[]).some(sized) || !isOld(nodes)) return nodes;
  return levelTraffic(clearTitles(nodes.map(spread)));
}
