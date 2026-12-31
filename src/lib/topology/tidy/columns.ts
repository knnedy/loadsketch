export interface Link {
  from: number;
  to: number;
}

// Links that lead back to where the traffic came from. Without them there are
// no loops, so everything else can point to the right.
function findBackLinks(count: number, links: Link[]): Set<Link> {
  const out: Link[][] = Array.from({ length: count }, () => []);
  const entered = new Array<number>(count).fill(0);
  for (const link of links) {
    out[link.from].push(link);
    entered[link.to]++;
  }
  const back = new Set<Link>();
  const state = new Uint8Array(count);
  const [OPEN, DONE] = [1, 2];
  const visit = (start: number) => {
    if (state[start]) return;
    state[start] = OPEN;
    const path = [{ at: start, next: 0 }];
    while (path.length) {
      const step = path[path.length - 1];
      const link = out[step.at][step.next++];
      if (!link) {
        state[step.at] = DONE;
        path.pop();
      } else if (state[link.to] === OPEN) back.add(link);
      else if (!state[link.to]) {
        state[link.to] = OPEN;
        path.push({ at: link.to, next: 0 });
      }
    }
  };
  for (let i = 0; i < count; i++) if (!entered[i]) visit(i);
  for (let i = 0; i < count; i++) visit(i);
  return back;
}

// How many steps each item is from where the traffic starts. An item that
// starts something later on moves up to it, so its link stays short.
export function columnsOf(count: number, links: Link[]) {
  const back = findBackLinks(count, links);
  const ahead = links.filter((link) => !back.has(link));
  const before: number[][] = Array.from({ length: count }, () => []);
  const after: number[][] = Array.from({ length: count }, () => []);
  for (const { from, to } of ahead) {
    after[from].push(to);
    before[to].push(from);
  }

  const column = new Array<number>(count).fill(0);
  const left = before.map((list) => list.length);
  const order = left.flatMap((n, i) => (n ? [] : [i]));
  for (const at of order) {
    for (const to of after[at]) {
      column[to] = Math.max(column[to], column[at] + 1);
      if (!--left[to]) order.push(to);
    }
  }
  for (const at of order.reverse()) {
    if (after[at].length <= before[at].length) continue;
    column[at] = Math.min(...after[at].map((to) => column[to])) - 1;
  }
  return { column, back };
}
