// Rows are counted in halves, so a card can sit between two others.
export const ROW = 2;

export interface Item {
  // The first and last column it covers.
  from: number;
  to: number;
  // In half rows.
  height: number;
  group: number;
  // A long link passing by. It needs a free line, but not a whole row.
  passing?: boolean;
}

type Span = Pick<Item, "from" | "to">;

// The next item above or below, and how far away it has to stay.
interface Near {
  item: number;
  room: number;
}

export interface Pull {
  left: number;
  right: number;
  weight: number;
  // Leads back, so it says nothing about what crosses what.
  back?: boolean;
}

// Items and groups from top to bottom, and the items in each group likewise.
interface Order {
  blocks: number[];
  inside: number[][];
}

interface Found {
  order: Order;
  rows: Int32Array;
  cost: number;
}

const CROSSING = 3;
const THROUGH_GROUP = 5;
const TALLER = 0.4;
// Two items that change places, so the user finds things where they were.
const SWAPPED = 0.85;
// How many arrangements to try, which keeps large designs quick.
const TRIES = 30_000;
// A design that is already tidy only changes for something worth seeing.
const WORTH_IT = 2;

// `startY` is where each item is now, in half rows.
export function rowsOf(items: Item[], pulls: Pull[], groups: number, startY: number[]): number[] {
  const count = items.length;
  const spans = Array.from({ length: groups }, () => ({ from: Infinity, to: -Infinity }));
  for (const { group, from, to } of items) {
    if (group < 0) continue;
    spans[group].from = Math.min(spans[group].from, from);
    spans[group].to = Math.max(spans[group].to, to);
  }
  // A block is a group (below `groups`) or an item on its own.
  const blockOf = items.map((item, i) => (item.group < 0 ? groups + i : item.group));
  const spanOf = (block: number) => (block < groups ? spans[block] : items[block - groups]);
  const pullsOf: number[][] = items.map(() => []);
  pulls.forEach(({ left, right }, i) => {
    pullsOf[left].push(i);
    pullsOf[right].push(i);
  });
  const gaps = new Map<number, Pull[]>();
  for (const pull of pulls) {
    if (pull.back) continue;
    const gap = items[pull.left].to;
    gaps.set(gap, [...(gaps.get(gap) ?? []), pull]);
  }

  const members = (order: Order, block: number) =>
    block < groups ? order.inside[block] : [block - groups];
  const flat = (order: Order) => order.blocks.flatMap((block) => members(order, block));

  // Pairs that share a column, the upper one first.
  const above: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      const [a, b] = [items[i], items[j]];
      if (a.passing || b.passing || a.from > b.to || b.from > a.to) continue;
      if (startY[i] !== startY[j]) above.push(startY[i] < startY[j] ? [i, j] : [j, i]);
    }
  }

  // What only depends on the order: links that cross or run through a group,
  // and items that changed places.
  function tangles(order: Order): number {
    const rank = new Int32Array(count);
    flat(order).forEach((item, i) => (rank[item] = i));
    const ends = order.inside.map((list) => [rank[list[0]], rank[list[list.length - 1]]]);
    let cost = 0;
    for (const [upper, lower] of above) if (rank[upper] > rank[lower]) cost += SWAPPED;
    for (const [gap, list] of gaps) {
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          if (a.left === b.left || a.right === b.right) continue;
          if (rank[a.left] < rank[b.left] !== rank[a.right] < rank[b.right]) cost += CROSSING;
        }
        const low = Math.min(rank[a.left], rank[a.right]);
        const high = Math.max(rank[a.left], rank[a.right]);
        for (let g = 0; g < groups; g++) {
          if (spans[g].from > gap || spans[g].to <= gap) continue;
          if (ends[g][0] > low && ends[g][1] < high) cost += THROUGH_GROUP;
        }
      }
    }
    return cost;
  }

  function roomBetween(above: number, below: number): number {
    const a = items[above];
    const b = items[below];
    // The name of a group is above its cards, so nothing passes right there.
    if (a.passing) return b.group >= 0 && a.group !== b.group ? ROW : 1;
    return a.height - (b.passing ? 1 : 0);
  }

  // The rows for one order: short, level links, with nothing on top of another.
  function settle(order: Order): { rows: Int32Array; cost: number } {
    const below: Near[][] = items.map(() => []);
    const over: Near[][] = items.map(() => []);
    const keepApart = (a: number, b: number) => {
      const room = roomBetween(a, b);
      below[a].push({ item: b, room });
      over[b].push({ item: a, room });
    };
    // Only the nearest ones matter, the rest follows from those.
    const stack = (list: number[], span: (one: number) => Span, meet: (a: number, b: number) => void) => {
      const last = new Map<number, number>();
      for (const one of list) {
        const met = new Set<number>();
        for (let column = span(one).from; column <= span(one).to; column++) {
          const other = last.get(column);
          last.set(column, one);
          if (other === undefined || met.has(other)) continue;
          met.add(other);
          meet(other, one);
        }
      }
    };
    for (const list of order.inside) stack(list, (item) => items[item], keepApart);
    const all = order.blocks.map((block) => members(order, block));
    const first = new Map(order.blocks.map((b, i) => [b, all[i].filter((one) => !over[one].length)]));
    const final = new Map(order.blocks.map((b, i) => [b, all[i].filter((one) => !below[one].length)]));
    stack(order.blocks, spanOf, (a, b) => {
      for (const one of final.get(a)!) for (const other of first.get(b)!) keepApart(one, other);
    });

    const rows = new Int32Array(count);
    for (const item of flat(order)) {
      for (const near of over[item]) {
        rows[item] = Math.max(rows[item], rows[near.item] + near.room);
      }
    }

    const cost = (pull: Pull, apart: number) => pull.weight * (apart + 0.15 * apart * apart);
    const mark = new Int32Array(count);
    let turn = 0;
    // Everything that has to come along when `start` moves by half a row.
    // `along` also takes what it is level with: to the left, right or both.
    const gather = (start: number, by: number, along: number): number[] => {
      turn++;
      const set = [start];
      mark[start] = turn;
      const add = (item: number) => {
        if (mark[item] === turn) return;
        mark[item] = turn;
        set.push(item);
      };
      for (let i = 0; i < set.length; i++) {
        const item = set[i];
        for (const near of by > 0 ? below[item] : over[item]) {
          if (Math.abs(rows[near.item] - rows[item]) <= near.room) add(near.item);
        }
        if (!along) continue;
        for (const p of pullsOf[item]) {
          const { left, right } = pulls[p];
          if (rows[left] !== rows[right]) continue;
          if (along & 1 && right === item) add(left);
          if (along & 2 && left === item) add(right);
        }
      }
      return set;
    };
    const gain = (set: number[], by: number): number => {
      let change = 0;
      for (const item of set) {
        for (const p of pullsOf[item]) {
          const pull = pulls[p];
          const other = pull.left === item ? pull.right : pull.left;
          if (mark[other] === turn) continue;
          const now = rows[item] - rows[other];
          change += cost(pull, Math.abs(now + by)) - cost(pull, Math.abs(now));
        }
      }
      return change;
    };
    for (let round = 0, moved = true; moved && round < 12; round++) {
      moved = false;
      for (let item = 0; item < count; item++) {
        let level = 0;
        for (const p of pullsOf[item]) {
          const { left, right } = pulls[p];
          if (rows[left] === rows[right]) level |= left === item ? 2 : 1;
        }
        for (let along = 0; along < 4; along++) {
          // Without anything level on that side it is the same move again.
          if ((along & level) !== along) continue;
          for (const by of [-1, 1]) {
            for (let steps = 0; steps < 200; steps++) {
              const set = gather(item, by, along);
              if (gain(set, by) >= -1e-6) break;
              for (const one of set) rows[one] += by;
              moved = true;
            }
          }
        }
      }
    }

    let top = Infinity;
    let bottom = -Infinity;
    for (let i = 0; i < count; i++) {
      top = Math.min(top, rows[i]);
      bottom = Math.max(bottom, rows[i] + items[i].height);
    }
    let total = (bottom - top) * TALLER;
    for (const pull of pulls) total += cost(pull, Math.abs(rows[pull.left] - rows[pull.right]));
    for (let i = 0; i < count; i++) rows[i] -= top;
    return { rows, cost: total };
  }

  function orderBy(key: number[]): Order {
    const inside: number[][] = Array.from({ length: groups }, () => []);
    items.forEach(({ group }, i) => group >= 0 && inside[group].push(i));
    const mean = (list: number[]) => list.reduce((sum, i) => sum + key[i], 0) / list.length;
    const keyOf = (block: number) => (block < groups ? mean(inside[block]) : key[block - groups]);
    for (const list of inside) list.sort((a, b) => key[a] - key[b]);
    const blocks = [...new Set(blockOf)];
    const keys = new Map(blocks.map((block) => [block, keyOf(block)]));
    return { blocks: blocks.sort((a, b) => keys.get(a)! - keys.get(b)!), inside };
  }

  // Lines everything up with what it is linked to, from both sides in turn.
  function* untangle(order: Order) {
    yield order;
    for (let pass = 0; pass < 10; pass++) {
      const key = new Array<number>(count);
      flat(order).forEach((item, i) => (key[item] = i));
      const next = [...key];
      const rightwards = pass % 2 === 0;
      const columns = items.map((_, i) => i).sort((a, b) =>
        rightwards ? items[a].from - items[b].from : items[b].to - items[a].to,
      );
      for (const item of columns) {
        let sum = 0;
        let n = 0;
        for (const p of pullsOf[item]) {
          const { left, right, back } = pulls[p];
          if (back || (rightwards ? right : left) !== item) continue;
          sum += next[rightwards ? left : right];
          n++;
        }
        if (n) next[item] = sum / n;
      }
      order = orderBy(next);
      yield order;
    }
  }

  const isSame = (rows: Int32Array) => {
    const shown = items.flatMap((item, i) => (item.passing ? [] : [i]));
    const by = startY[shown[0]] - rows[shown[0]];
    return shown.every((i) => Math.abs(startY[i] - rows[i] - by) < 0.1);
  };

  let tries = Math.max(6, Math.round(TRIES / (count + pulls.length) ** 1.25));
  let best: Found | null = null;
  const consider = (order: Order): boolean => {
    const least = tangles(order);
    if (best && least >= best.cost - 1e-6) return false;
    tries--;
    const { rows, cost } = settle(order);
    if (best && cost + least >= best.cost - 1e-6) return false;
    best = { order, rows, cost: cost + least };
    return true;
  };

  // Moves one item or group at a time to every other place in its list.
  const improve = (canMove: (block: number) => boolean) => {
    for (let better = true; better && tries > 0; ) {
      better = false;
      for (let which = 0; which <= groups; which++) {
        const listOf = ({ blocks, inside }: Order) => (which ? inside[which - 1] : blocks);
        const { length } = listOf(best!.order);
        for (let i = 0; i < length; i++) {
          for (let j = 0; j < length && tries > 0; j++) {
            const { blocks, inside } = best!.order;
            const list = [...listOf(best!.order)];
            const block = which ? groups + list[i] : list[i];
            if (i === j || !canMove(block)) continue;
            list.splice(j, 0, ...list.splice(i, 1));
            const order = which
              ? { blocks, inside: inside.map((old, g) => (g === which - 1 ? list : old)) }
              : { blocks: list, inside };
            if (consider(order)) better = true;
          }
        }
      }
    }
  };

  // What was there comes first, so nothing changes places without a reason.
  const current = orderBy(startY);
  consider(current);
  if (tries > count) improve((block) => block >= groups && !!items[block - groups].passing);
  const first = best!;
  const orders = [...untangle(first.order), ...untangle(orderBy(items.map((_, i) => i)))];
  const tangled = new Map(orders.map((order) => [order, tangles(order)]));
  orders.sort((a, b) => tangled.get(a)! - tangled.get(b)!);
  for (const order of orders) if (tries > 0) consider(order);
  improve(() => true);
  const { rows, cost } = best!;
  return [...(isSame(first.rows) && cost > first.cost - WORTH_IT ? first.rows : rows)];
}
