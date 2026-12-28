import { STEP } from "./grid";
import { CARD } from "./kinds";
import type { Box, Point } from "./placement";

export type Arrangement = "row" | "column" | "across" | "down";
export type Item = Box & { id: string };

const TOO_CLOSE = 24;
const GAP = { x: STEP.x - CARD.width, y: STEP.y - CARD.height };

// Everything is written for left to right, and turned for top to bottom.
const turned = ({ id, x, y, width, height }: Item): Item => ({
  id,
  x: y,
  y: x,
  width: height,
  height: width,
});
const centre = (item: Item) => item.x + item.width / 2;
const level = (item: Item) => item.y + item.height / 2;

// Things above each other share a place, so a stack of servers stays a stack.
function stacksOf(items: Item[]) {
  const stacks: { from: number; to: number; items: Item[] }[] = [];
  for (const item of items.toSorted((a, b) => centre(a) - centre(b))) {
    const last = stacks.at(-1);
    if (last && (centre(item) <= last.to || item.x <= centre(last.items[0]))) {
      last.from = Math.min(last.from, item.x);
      last.to = Math.max(last.to, item.x + item.width);
      last.items.push(item);
    } else {
      stacks.push({ from: item.x, to: item.x + item.width, items: [item] });
    }
  }
  return stacks;
}

// On the line most of them are on already, and next to each other.
function inRow(items: Item[], gap: number): Item[] {
  const levels = items.map(level).toSorted((a, b) => a - b);
  const line = levels[Math.floor((levels.length - 1) / 2)];
  let end = -Infinity;
  return items
    .toSorted((a, b) => centre(a) - centre(b) || a.y - b.y)
    .map((item) => {
      const x = item.x < end + TOO_CLOSE ? end + gap : item.x;
      end = x + item.width;
      return { ...item, x, y: line - item.height / 2 };
    });
}

// The first and the last stay, unless there is too little room between them.
function evenly(items: Item[]): Item[] {
  const stacks = stacksOf(items);
  const wide = stacks.reduce((sum, { from, to }) => sum + to - from, 0);
  const room = stacks.at(-1)!.to - stacks[0].from - wide;
  const gap = Math.max(TOO_CLOSE, room / (stacks.length - 1));
  let at = stacks[0].from;
  return stacks.flatMap(({ from, to, items }) => {
    const by = at - from;
    at += to - from + gap;
    return items.map((item) => ({ ...item, x: item.x + by }));
  });
}

export function arrange(items: Item[], how: Arrangement): Map<string, Point> {
  const across = how === "row" || how === "across";
  const place = (all: Item[]) =>
    how === "row" ? inRow(all, GAP.x) : how === "column" ? inRow(all, GAP.y) : evenly(all);
  const done = across ? place(items) : place(items.map(turned)).map(turned);
  return new Map(
    done.map(({ id, x, y }) => [id, { x: Math.round(x), y: Math.round(y) }]),
  );
}

// Spacing needs three places to have something to even out.
export function arrangementsFor(items: Item[]): Arrangement[] {
  if (items.length < 2) return [];
  return [
    "row",
    "column",
    ...(stacksOf(items).length > 2 ? (["across"] as const) : []),
    ...(stacksOf(items.map(turned)).length > 2 ? (["down"] as const) : []),
  ];
}
