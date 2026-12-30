import { orderGraph } from "./graph";
import type { LoadProfile } from "./load-profile";
import { framesOf, type Work } from "./recording";
import { REFUSAL_FLOOR } from "./summary";
import type { Frame, SimGraph } from "./types";
import { endsBehind } from "./verdict";

// Sets how much is sent in all, with everyone keeping their part of it. When
// nobody sends anything yet, they start out equal.
export function spread(amounts: number[], total: number): number[] {
  if (amounts.length === 1) return [total];
  const sum = amounts.reduce((a, b) => a + b, 0);
  const parts = amounts.map((amount) => {
    const part = sum > 0 ? amount / sum : 1 / amounts.length;
    return Number((part * total).toPrecision(3));
  });
  // What rounding left over goes to the largest, so it adds up to the total.
  const largest = parts.indexOf(Math.max(...parts));
  const rest = parts.reduce((left, part, i) => (i === largest ? left : left - part), total);
  parts[largest] = Math.max(0, Number(rest.toFixed(6)));
  return parts;
}

export const sentBy = (graph: SimGraph) =>
  graph.nodes.reduce((sum, node) => (node.role === "source" ? sum + node.rps : sum), 0);

// The same design with another amount of traffic.
export function sending(graph: SimGraph, total: number): SimGraph {
  const sources = graph.nodes.filter(({ role }) => role === "source");
  const shares = spread(sources.map(({ rps }) => rps), total);
  const of = new Map(sources.map(({ id }, i) => [id, shares[i]]));
  return {
    ...graph,
    nodes: graph.nodes.map((node) => ({ ...node, rps: of.get(node.id) ?? node.rps })),
  };
}

// Out of room, over a rate limit or waited too long. Errors that were set by
// hand don't count, because they happen however little is sent.
const turnsAway = ({ nodes }: Frame) =>
  Object.values(nodes).some(
    ({ dropped, limited, timedOut }) => dropped + limited + timedOut >= REFUSAL_FLOOR,
  );

const RANGE = 100;
const CLOSE_ENOUGH = 1.015;

// The most that can be sent, with this shape, before something turns requests
// away or leaves a line at the end. Null when that is out of range.
export function* searchMost(graph: SimGraph, profile: LoadProfile): Work<number | null> {
  const ordered = orderGraph(graph);
  const now = sentBy(graph);
  if (!ordered.ok || now <= 0) return null;
  const { order } = ordered;
  function* works(total: number): Work<boolean> {
    // The first refusal settles it, so the rest of that run is skipped.
    const frames: Frame[] = [];
    for (const frame of framesOf(sending(graph, total), order, profile, [])) {
      yield frame;
      if (turnsAway(frame)) return false;
      frames.push(frame);
    }
    return !endsBehind(frames);
  }
  let low = now;
  let high = now;
  if (yield* works(now)) {
    do {
      low = high;
      high *= 2;
      if (high > now * RANGE) return null;
    } while (yield* works(high));
  } else {
    do {
      high = low;
      low /= 2;
      if (low < now / RANGE) return null;
    } while (!(yield* works(low)));
  }
  while (high / low > CLOSE_ENOUGH) {
    const middle = Math.sqrt(low * high);
    if (yield* works(middle)) low = middle;
    else high = middle;
  }
  return low;
}

// The end of the scale: a round number with room for a few times more than is
// sent now, and past the most the design can take.
const ROUND = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
export function topOf(total: number, most: number | null, times = 5) {
  const least = Math.max((total || 100) * times, (most ?? 0) * 1.25);
  const unit = 10 ** Math.floor(Math.log10(least));
  return ROUND.find((each) => each * unit >= least * 0.999)! * unit;
}

// Rounded down, so what is shown as the most always works.
export function roundDown(value: number) {
  const unit = 10 ** (Math.floor(Math.log10(value)) - 1);
  return Number((Math.floor(value / unit + 1e-9) * unit).toPrecision(2));
}

const STEPS = 100;
const CATCH = 0.02;

// Goes in round steps, and catches on the amounts that mean something.
export function amountAt(value: number, top: number, catches: number[]) {
  const near = (each: number) => Math.abs(each - value);
  const [caught] = catches
    .filter((each) => near(each) <= top * CATCH)
    .sort((a, b) => near(a) - near(b));
  const step = top / STEPS;
  return caught ?? Number((Math.round(value / step) * step).toPrecision(6));
}
