import { cardSize } from "../card-size";
import { NOTE_GAP, PAD, STEP, TITLE } from "../grid";
import { CARD, isArea, isNote, isPart } from "../kinds";
import { boundsOf, boxOf, sizeOf, type Box, type Point } from "../placement";
import type { AppEdge, AppNode } from "../types";
import { columnsOf, type Link } from "./columns";
import { ROW, rowsOf, type Item, type Pull } from "./rows";

// The shape of the space on a normal screen, width by height.
const SCREEN = 1.9;

type Place = { column: number; row: number };
interface Piece {
  places: Map<string, Place>;
  // The first and last row that is in use, for each column.
  edges: { top: number; bottom: number }[];
  at: Point;
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
// As people read: line by line, and from left to right in each.
function inReadingOrder<T>(list: T[], at: (one: T) => Point): T[] {
  const sorted = [...list].sort((a, b) => at(a).y - at(b).y);
  const line = new Map<T, number>();
  let top = -Infinity;
  for (const one of sorted) {
    const { y } = at(one);
    if (y - top > STEP.y * 0.45) top = y;
    line.set(one, top);
  }
  return sorted.sort((a, b) => line.get(a)! - line.get(b)! || at(a).x - at(b).x);
}
const cellsFor = (size: number, step: number, card: number) =>
  Math.max(1, Math.ceil((size + step - card - PAD - 4) / step));

function unionFind(count: number) {
  const parent = Array.from({ length: count }, (_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  return { find, join: (a: number, b: number) => (parent[find(a)] = find(b)) };
}

// Columns for one piece of the design, where parts of a group that aren't
// linked to each other still have to end up together.
function placeColumns(nodes: AppNode[], at: (i: number) => Point, groupOf: number[], links: Link[]) {
  const { column, back } = columnsOf(nodes.length, links);
  const linked = unionFind(nodes.length);
  for (const { from, to } of links) linked.join(from, to);
  const chains = new Map<number, number[]>();
  nodes.forEach((_, i) => {
    const chain = linked.find(i);
    chains.set(chain, [...(chains.get(chain) ?? []), i]);
  });
  const all = [...chains.values()].sort((a, b) => b.length - a.length);
  const spans = new Map<number, { from: number; to: number }>();
  const cover = (chain: number[]) => {
    for (const i of chain) {
      if (groupOf[i] < 0) continue;
      const span = spans.get(groupOf[i]);
      spans.set(groupOf[i], {
        from: Math.min(span?.from ?? Infinity, column[i]),
        to: Math.max(span?.to ?? -Infinity, column[i]),
      });
    }
  };

  let waiting = all.filter((chain) => chain.length > 1);
  while (waiting.length) {
    const next =
      waiting.find((chain) => chain.some((i) => spans.has(groupOf[i]))) ?? waiting[0];
    const shared = next.find((i) => spans.has(groupOf[i]));
    if (shared !== undefined) {
      const group = groupOf[shared];
      const first = Math.min(...next.filter((i) => groupOf[i] === group).map((i) => column[i]));
      const by = spans.get(group)!.from - first;
      for (const i of next) column[i] += by;
    }
    cover(next);
    waiting = waiting.filter((chain) => chain !== next);
  }

  // Cards without links fill their group from left to right.
  const loose = new Map<number, number[]>();
  for (const [i, ...more] of all) {
    if (more.length) continue;
    loose.set(groupOf[i], [...(loose.get(groupOf[i]) ?? []), i]);
  }
  for (const [group, list] of loose) {
    const span = spans.get(group);
    const from = span?.from ?? 0;
    const width = Math.max(
      span ? span.to - span.from + 1 : 1,
      Math.ceil(Math.sqrt(list.length)),
    );
    const taken = new Array<number>(width).fill(0);
    nodes.forEach((_, i) => {
      if (groupOf[i] === group && !list.includes(i)) taken[column[i] - from]++;
    });
    for (const i of inReadingOrder(list, at)) {
      const least = taken.indexOf(Math.min(...taken));
      column[i] = from + least;
      taken[least]++;
    }
  }
  const first = Math.min(...column);
  return { column: column.map((c) => c - first), back };
}

// A long link gets a free line past everything it isn't part of.
function passLinks(items: Item[], links: Link[], back: Set<Link>): Pull[] {
  const pulls: Pull[] = [];
  const spans = new Map<number, { from: number; to: number }>();
  for (const { group, from, to } of items) {
    const span = spans.get(group);
    spans.set(group, {
      from: Math.min(span?.from ?? Infinity, from),
      to: Math.max(span?.to ?? -Infinity, to),
    });
  }
  const lines: Item[] = [];
  const cards = items.length;
  for (const link of links) {
    const a = items[link.from];
    const b = items[link.to];
    if (back.has(link) || b.from <= a.to) {
      pulls.push({ left: link.from, right: link.to, weight: 0.3, back: true });
      continue;
    }
    const together = a.group === b.group;
    let left = link.from;
    const pass = (from: number, to: number, group: number) => {
      if (from > to) return from;
      const line = cards + lines.push({ from, to, height: 1, group, passing: true }) - 1;
      pulls.push({ left, right: line, weight: 1 });
      left = line;
      return to + 1;
    };
    const until = b.from - 1;
    let from = a.to + 1;
    if (together) from = pass(from, until, a.group);
    else {
      if (a.group >= 0) from = pass(from, Math.min(until, spans.get(a.group)!.to), a.group);
      const inside = b.group >= 0 ? Math.max(from, spans.get(b.group)!.from) : b.from;
      from = pass(from, inside - 1, -1);
      from = pass(from, until, b.group);
    }
    pulls.push({ left, right: link.to, weight: a.group >= 0 && together ? 1.3 : 1 });
  }
  items.push(...lines);
  return pulls;
}

function arrange(nodes: AppNode[], boxes: Map<string, Box>, edges: AppEdge[]): Piece {
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const names = [...new Set(nodes.flatMap((node) => node.parentId ?? []))];
  const groupOf = nodes.map((node) => (node.parentId ? names.indexOf(node.parentId) : -1));
  const seen = new Set<string>();
  const links: Link[] = [];
  for (const { source, target } of edges) {
    const from = index.get(source);
    const to = index.get(target);
    if (from === undefined || to === undefined || from === to) continue;
    if (seen.has(`${from}>${to}`)) continue;
    seen.add(`${from}>${to}`);
    links.push({ from, to });
  }

  const { column, back } = placeColumns(
    nodes,
    (i) => boxes.get(nodes[i].id)!,
    groupOf,
    links,
  );
  const items = nodes.map((node, i): Item => {
    const { width, height } = isPart(node) ? CARD : boxes.get(node.id)!;
    return {
      from: column[i],
      to: column[i] + cellsFor(width, STEP.x, CARD.width) - 1,
      height: cellsFor(height, STEP.y, CARD.height) * ROW,
      group: groupOf[i],
    };
  });
  const pulls = passLinks(items, links, back);
  const start = nodes.map((node) => {
    const { y } = boxes.get(node.id)!;
    return ((isArea(node) ? y + TITLE : y) / STEP.y) * ROW;
  });
  for (const { left, right } of pulls) {
    if (right >= nodes.length) start[right] = start[left];
  }
  const rows = rowsOf(items, pulls, names.length, start);
  const real = items.slice(0, nodes.length);
  const top = Math.min(...real.map((_, i) => rows[i]));
  const areas = new Map<number, { from: number; to: number; top: number; bottom: number }>();
  real.forEach(({ group, from, to, height }, i) => {
    const row = (rows[i] - top) / ROW;
    const key = group < 0 ? names.length + i : group;
    const area = areas.get(key) ?? { from, to, top: row, bottom: row };
    areas.set(key, {
      from: Math.min(area.from, from),
      to: Math.max(area.to, to),
      top: Math.min(area.top, row),
      bottom: Math.max(area.bottom, row + height / ROW),
    });
  });
  const used = Array.from({ length: Math.max(...real.map((item) => item.to)) + 1 }, (_, c) => {
    const here = [...areas.values()].filter((area) => area.from <= c && area.to >= c);
    return {
      top: Math.min(...here.map((area) => area.top)),
      bottom: Math.max(...here.map((area) => area.bottom)),
    };
  });
  return {
    places: new Map(
      nodes.map((node, i) => [node.id, { column: column[i], row: (rows[i] - top) / ROW }]),
    ),
    edges: used,
    at: boundsOf(nodes.map((node) => boxes.get(node.id)!)),
  };
}

// Puts pieces next to each other until `room` columns are full, then below, as
// close as their outlines allow.
function packInto(room: number, pieces: Piece[]) {
  const lines: { piece: Piece; column: number }[][] = [];
  let used = Infinity;
  for (const piece of pieces) {
    if (used + piece.edges.length > room) {
      lines.push([]);
      used = 0;
    }
    lines[lines.length - 1].push({ piece, column: used });
    used += piece.edges.length;
  }
  const places = new Map<string, Place>();
  const bottom = new Array<number>(room).fill(0);
  let width = 0;
  for (const line of lines) {
    const row = Math.max(
      ...line.flatMap(({ piece, column }) =>
        piece.edges.map(({ top }, c) => bottom[column + c] - top),
      ),
    );
    for (const { piece, column } of line) {
      piece.edges.forEach((edge, c) => (bottom[column + c] = row + edge.bottom));
      width = Math.max(width, column + piece.edges.length);
      for (const [id, place] of piece.places) {
        places.set(id, { column: place.column + column, row: place.row + row });
      }
    }
  }
  return { places, size: Math.max((width * STEP.x) / SCREEN, Math.max(...bottom) * STEP.y) };
}

// Of all the ways to pack, the one that can be shown the largest.
function pack(pieces: Piece[]): Map<string, Place> {
  const widest = Math.max(...pieces.map((piece) => piece.edges.length));
  const total = sum(pieces.map((piece) => piece.edges.length));
  let best = packInto(widest, pieces);
  for (let room = widest + 1; room <= total; room++) {
    if ((room * STEP.x) / SCREEN > best.size + STEP.x) break;
    const next = packInto(room, pieces);
    if (next.size < best.size) best = next;
  }
  return best.places;
}

// Free notes go in a row, above the design if that is where they were.
function placeNotes(notes: AppNode[], old: Box, now: Box): Map<string, Point> {
  const at = new Map<string, Point>();
  const sorted = [...notes].sort((a, b) => a.position.x - b.position.x);
  const isAbove = (note: AppNode) => note.position.y + sizeOf(note).height <= old.y;
  const above = sorted.filter(isAbove);
  const tallest = Math.max(0, ...above.map((note) => sizeOf(note).height));
  const line = (list: AppNode[], y: number) => {
    let { x } = now;
    for (const note of list) {
      at.set(note.id, { x, y });
      x += sizeOf(note).width + NOTE_GAP;
    }
  };
  line(above, now.y - NOTE_GAP - tallest);
  line(sorted.filter((note) => !isAbove(note)), now.y + now.height + NOTE_GAP);
  return at;
}

// Puts everything on the same grid as the templates: traffic flows to the
// right, and what is linked is as level and as close as it can be.
export function tidyLayout(nodes: AppNode[], edges: AppEdge[]): AppNode[] {
  const boxes = new Map(nodes.map((node) => [node.id, boxOf(node, nodes)]));
  const full = new Set(nodes.flatMap((node) => node.parentId ?? []));
  const notes = nodes.filter((node) => isNote(node) && !node.parentId);
  const items = nodes.filter(
    (node) => !(isArea(node) && full.has(node.id)) && !notes.includes(node),
  );
  if (!items.length) return nodes;

  const index = new Map(items.map((node, i) => [node.id, i]));
  const joined = unionFind(items.length);
  const firstIn = new Map<string, number>();
  items.forEach(({ parentId }, i) => {
    if (!parentId) return;
    joined.join(firstIn.get(parentId) ?? i, i);
    firstIn.set(parentId, i);
  });
  for (const { source, target } of edges) {
    const from = index.get(source);
    const to = index.get(target);
    if (from !== undefined && to !== undefined) joined.join(from, to);
  }
  const pieces = new Map<number, AppNode[]>();
  items.forEach((node, i) => {
    const piece = joined.find(i);
    pieces.set(piece, [...(pieces.get(piece) ?? []), node]);
  });
  const places = pack(
    inReadingOrder(
      [...pieces.values()].map((piece) => arrange(piece, boxes, edges)),
      (piece) => piece.at,
    ),
  );

  const spots = new Map<string, Box>();
  for (const node of items) {
    const { column, row } = places.get(node.id)!;
    const size = isPart(node) ? cardSize(node.data) : sizeOf(node);
    // Traffic cards are narrower, so they move over to keep the gaps equal.
    const over = isPart(node) ? CARD.width - size.width : 0;
    const up = isArea(node) ? { x: PAD, y: TITLE } : { x: 0, y: 0 };
    spots.set(node.id, {
      x: column * STEP.x + over - up.x,
      y: row * STEP.y - up.y,
      ...size,
    });
  }
  for (const id of full) {
    const inside = items.filter((node) => node.parentId === id);
    const { x, y, width, height } = boundsOf(inside.map((node) => spots.get(node.id)!));
    spots.set(id, {
      x: x - PAD,
      y: y - TITLE,
      width: width + PAD * 2,
      height: height + TITLE + PAD,
    });
  }

  const solid = nodes.filter((node) => !notes.includes(node));
  const old = boundsOf(solid.map((node) => boxes.get(node.id)!));
  const now = boundsOf([...spots.values()]);
  // The design stays where it was on the canvas.
  const move = { x: old.x - now.x, y: old.y - now.y };
  const noteAt = placeNotes(notes, old, { ...now, x: old.x, y: old.y });

  return nodes.map((node): AppNode => {
    const position = noteAt.get(node.id);
    if (position) return { ...node, position };
    const spot = spots.get(node.id);
    if (!spot) return node;
    const parent = node.parentId ? spots.get(node.parentId) : undefined;
    const { width, height } = spot;
    return {
      ...node,
      position: parent
        ? { x: spot.x - parent.x, y: spot.y - parent.y }
        : { x: spot.x + move.x, y: spot.y + move.y },
      ...(full.has(node.id) && {
        ...(node.width && { width }),
        ...(node.height && { height }),
        style: { ...node.style, width, height },
      }),
    };
  });
}
