import { limitOf, perSecond } from "./recording";
import type { Frame, NodeFrame, SimEdge, SimGraph, SimNode } from "./types";

// Trouble that is still there long after what started it has passed.
export interface Lasting {
  id: string;
  // When it should have been over.
  second: number;
  title: string;
  // What keeps it that way, and then with the numbers.
  because: string;
  why: string;
  // The links on the way there that try again.
  links: string[];
}

// This long after the cause, a line that only has to empty is mostly gone.
const WAIT_S = 30;
const LOOK_S = 10;
const VISIBLE_RATE = 0.5;
const NOTICEABLE = 0.01;
// Rounding aside, the traffic is what it was.
const SAME = 0.01;
const FEW = 10;
// Work that is only tried again now and then doesn't keep anything busy.
const MORE = 1.2;

const mean = (frames: Frame[], pick: (frame: Frame) => number) =>
  frames.reduce((sum, frame) => sum + pick(frame), 0) / Math.max(1, frames.length);

const lostShare = ({ totals: { generated, goodput, lost } }: Frame) =>
  generated > 0 ? (Math.max(0, generated - goodput) + lost) / generated : 0;

// It turns requests away, or its line is longer than what it does in a second.
export const overloadedIn = (id: string, frames: Frame[]) => {
  const over = (pick: (now: NodeFrame) => number) => mean(frames, ({ nodes }) => pick(nodes[id]));
  return (
    over(({ served, queue }) => served + queue) > 0 &&
    (over(({ dropped, timedOut }) => dropped + timedOut) >= VISIBLE_RATE || over(({ queue }) => queue) >= Math.max(FEW, over(({ served }) => served)))
  );
};

const BECAUSE = "Failed requests keep being tried again.";

// The last thing that was different from how the run ends, and when.
function causeIn(frames: Frame[]) {
  const usual = frames[frames.length - 1].totals.generated;
  const whatIn = ({ nodes, totals }: Frame) => {
    const all = Object.values(nodes);
    if (all.some(({ down, lost }) => down || lost)) return "the outage";
    if (all.some(({ slow }) => slow)) return "the slowdown";
    if (Math.abs(totals.generated - usual) <= usual * SAME) return null;
    return totals.generated > usual ? "the spike" : "the dip";
  };
  const until = frames.findLastIndex((frame) => whatIn(frame) !== null) + 1;
  if (until === 0) return null;
  return { name: whatIn(frames[until - 1])!, from: frames.findIndex((frame) => whatIn(frame) !== null), until };
}

// Every link that leads there on which calls are tried again.
function retriesOn(id: string, { nodes, edges }: SimGraph, frames: Frame[]): SimEdge[] {
  const queues = new Set(nodes.filter(({ role }) => role === "queue").map((node) => node.id));
  const reached = new Set([id]);
  const found: SimEdge[] = [];
  for (const at of reached) {
    for (const edge of edges) {
      if (edge.target !== at || edge.share === 0 || queues.has(edge.source)) continue;
      if (mean(frames, (frame) => frame.edges[edge.id].retry) >= VISIBLE_RATE) found.push(edge);
      reached.add(edge.source);
    }
  }
  return found;
}

// What stays overloaded by requests that are tried again, once the traffic and
// every component are as they were when all of it kept up.
export function lastingIn(
  { graph, frames }: { graph: SimGraph; frames: Frame[] },
  nameOf: (id: string) => string,
): Lasting | null {
  if (frames.length === 0) return null;
  const cause = causeIn(frames);
  if (!cause || cause.from < LOOK_S || cause.until + WAIT_S > frames.length - LOOK_S) return null;
  const before = frames.slice(cause.from - LOOK_S, cause.from);
  const after = frames.slice(cause.until + WAIT_S - LOOK_S, cause.until + WAIT_S);
  const end = frames.slice(-LOOK_S);
  const [was, then, now] = [before, after, end].map((some) => mean(some, lostShare));
  // Once it gets better by itself, it only needs more time.
  if (now < was + NOTICEABLE || now < then * 0.9) return null;

  const offered = (node: SimNode, some: Frame[]) => mean(some, ({ nodes }) => nodes[node.id].offered);
  const last = end[end.length - 1];
  const [worst] = graph.nodes
    .filter(({ id, role }) => role !== "source" && overloadedIn(id, end) && !overloadedIn(id, before))
    .map((node) => ({ node, limit: limitOf(node, last.nodes[node.id]), usual: offered(node, before), gets: offered(node, end) }))
    .filter(({ node, usual, gets }) => gets > usual * MORE && retriesOn(node.id, graph, end).length > 0)
    .sort((a, b) => b.gets / b.limit - a.gets / a.limit);
  if (!worst) return null;
  const { node, limit, usual, gets } = worst;
  return {
    id: node.id,
    second: cause.until + WAIT_S,
    title: `${nameOf(node.id)} doesn't recover after ${cause.name}`,
    because: BECAUSE,
    why: `${BECAUSE} It still gets ${perSecond(gets)} and can handle ${perSecond(limit)}. Before ${cause.name} it got ${perSecond(usual)}.`,
    links: retriesOn(node.id, graph, end).map((edge) => edge.id),
  };
}
