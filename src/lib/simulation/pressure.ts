import type { SimEdge, SimNode } from "./types";

// A component can't have more calls waiting than it has places. So a line
// behind it stops growing, and it goes no faster than whatever it waits for.

// Everything one component waits for, from near to far. Places in the lists
// stand for components: the component itself is the first.
export interface Waits {
  nodes: SimNode[];
  steps: { edge: SimEdge; from: number; to: number }[];
}

export function waitsFor(
  start: SimNode,
  order: string[],
  nodes: Map<string, SimNode>,
  outgoing: Map<string, SimEdge[]>,
  counts: (edge: SimEdge) => boolean,
): Waits {
  const place = new Map([[start.id, 0]]);
  const found = [start];
  const steps: Waits["steps"] = [];
  for (const at of order) {
    const from = place.get(at);
    if (from === undefined) continue;
    for (const edge of outgoing.get(at) ?? []) {
      const target = nodes.get(edge.target);
      if (!target || !(edge.share > 0) || !counts(edge)) continue;
      let to = place.get(edge.target);
      if (to === undefined) {
        to = found.push(target) - 1;
        place.set(edge.target, to);
      }
      steps.push({ edge, from, to });
    }
  }
  return { nodes: found, steps };
}

export interface Now {
  // The part of the requests to its source that takes a link, and what a
  // component sends on of what it gets.
  portionOf: (edge: SimEdge) => number;
  sendsOn: (node: SimNode) => number;
  // What it can do in a second, its line, and what came a moment ago.
  speedOf: (node: SimNode) => number;
  lineOf: (id: string) => number;
  cameOf: (id: string) => number;
  // How many calls each component can have waiting behind it itself.
  insideOf: (id: string) => number | undefined;
}

export interface Pressure {
  // The most it can finish in a second, because of what it waits for.
  speed: number;
  // How many calls can wait behind it, and how many more that is than now.
  // Below zero there are too many, and the lines have to shrink first.
  line: number;
  room: number;
  // The lines behind it are too short for that, so they refuse the rest.
  refuses: boolean;
  // Everything on the way to what it waits for.
  path: string[];
}

// `bareS` is how long a request takes a place when nothing has a line.
export function pressureOn(
  { nodes, steps }: Waits,
  places: number,
  bareS: number,
  started: number,
  now: Now,
): Pressure | null {
  if (!(bareS > 0)) return null;
  const alone = places / bareS;
  const visits = new Float64Array(nodes.length);
  visits[0] = 1;
  for (const { edge, from, to } of steps) {
    visits[to] += visits[from] * now.sendsOn(nodes[from]) * now.portionOf(edge);
  }
  const partOf = (at: number) => {
    const came = now.cameOf(nodes[at].id);
    return came > 0 ? Math.min(1, (visits[at] * started) / came) : 1;
  };
  let speed = alone;
  let slowest = 0;
  for (let at = 1; at < nodes.length; at++) {
    if (!(visits[at] > 0)) continue;
    const all = now.speedOf(nodes[at]);
    // Even on its own it could not fill this one.
    if (all / visits[at] >= speed && now.cameOf(nodes[at].id) <= visits[at] * started * 1.0001) continue;
    const others = Math.max(0, now.cameOf(nodes[at].id) - visits[at] * started);
    const most = Math.max(all * partOf(at), all - others) / visits[at];
    if (most < speed) [speed, slowest] = [most, at];
  }
  // Its own places are what stops it, or nothing does.
  if (slowest === 0) return null;
  const longest = (places / speed) * 1000;
  if (steps.some(({ edge }) => edge.timeoutMs > 0 && edge.timeoutMs <= longest)) return null;

  const line = places - speed * bareS;
  const fits = new Float64Array(nodes.length).fill(-1);
  // Calls at the same time wait in several lines with one place.
  const behind = new Float64Array(nodes.length);
  fits[slowest] = nodes[slowest].buffer * partOf(slowest);
  let most = 0;
  for (let i = steps.length - 1; i >= 0; i--) {
    const { from, to } = steps[i];
    const below = now.lineOf(nodes[to].id) * partOf(to) + behind[to];
    behind[from] = nodes[from].fanout === "split" ? behind[from] + below : Math.max(behind[from], below);
    if (fits[to] < 0) continue;
    if (from === 0) most = Math.max(most, fits[to]);
    else {
      const inside = now.insideOf(nodes[from].id);
      const own = inside === undefined ? fits[to] : nodes[from].buffer * partOf(from) + Math.min(inside, fits[to]);
      fits[from] = Math.max(fits[from], own);
    }
  }
  return {
    speed,
    line: Math.min(line, most),
    room: line - behind[0],
    // What is refused takes no place.
    refuses: line >= most,
    path: nodes.filter((_, at) => fits[at] >= 0).map(({ id }) => id),
  };
}
