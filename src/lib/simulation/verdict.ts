import { formatRateCompact } from "./capacity";
import { isAsyncEdge, untestedIn } from "./graph";
import { estimateNodeLatency, formatLatency } from "./latency-display";
import { timesSlower } from "./slow";
import type { Frame, NodeFrame, SimGraph, SimNode } from "./types";

// What there is to say about a run that lost nothing.
export interface Calm {
  title: string;
  why: string;
}

// A line this short, or gone within a second, is not worth a word.
const FEW = 10;
const BEFORE_S = 10;

const count = (value: number) => formatRateCompact(Math.round(value));
const clock = (second: number) => `${Math.floor(second / 60)}:${String(second % 60).padStart(2, "0")}`;
const isLong = ({ queue, served }: NodeFrame) => queue >= FEW && queue >= served;

// Work is left over at the end. After an outage that is fine, as long as the
// line gets shorter.
export const isBehind = (now: NodeFrame, before: NodeFrame, outage: boolean) =>
  isLong(now) && (!outage || now.queue > before.queue);

// The same for a run without outages, from how it looked at the end.
export const endsBehind = (frames: Frame[]) =>
  Object.keys(frames[0].nodes).some((id) => isBehind(...lastTwo(frames, id), false));

const lastTwo = (frames: Frame[], id: string) =>
  [frames[frames.length - 1], frames[Math.max(0, frames.length - 1 - BEFORE_S)]].map(
    ({ nodes }) => nodes[id],
  ) as [NodeFrame, NodeFrame];

// The longest line that is still there at the end, and since when.
export function behindIn({ graph, frames }: { graph: SimGraph; frames: Frame[] }, outage: boolean) {
  const [worst] = graph.nodes
    .filter(({ id, role }) => role !== "source" && isBehind(...lastTwo(frames, id), outage))
    .sort((a, b) => frames.at(-1)!.nodes[b.id].queue - frames.at(-1)!.nodes[a.id].queue);
  if (!worst) return null;
  const empty = frames.findLastIndex(({ nodes }) => nodes[worst.id].queue < 1);
  return { node: worst, second: Math.min(frames.length, empty + 2) };
}

const waitersOf = ({ role }: SimNode) => (role === "queue" ? "messages" : "requests");

// How the line looks at the end, and how long it still takes at this pace.
export function leftText(node: SimNode, frames: Frame[]) {
  const [now, before] = lastTwo(frames, node.id);
  const left = `${count(now.queue)} ${waitersOf(node)} are still waiting at the end`;
  if (now.queue > before.queue * 1.0001) return `${left}, and the line keeps growing.`;
  const pace = (before.queue - now.queue) / BEFORE_S;
  if (pace <= 0) return `${left}.`;
  const minutes = Math.round(now.queue / pace / 60);
  const after = minutes < 1 ? "within a minute" : minutes === 1 ? "about a minute later" : `about ${count(minutes)} minutes later`;
  return `${left}. At this pace they are gone ${after}.`;
}

// The longest line of the run, and when it was gone.
function longestText({ nodes }: SimGraph, frames: Frame[], nameOf: (id: string) => string) {
  let most: { node: SimNode; at: number; queue: number } | null = null;
  for (const node of nodes) {
    if (node.role !== "queue") continue;
    frames.forEach((frame, at) => {
      const now = frame.nodes[node.id];
      if (isLong(now) && now.queue > (most?.queue ?? 0)) most = { node, at, queue: now.queue };
    });
  }
  if (!most) return "";
  const { node, at, queue } = most as { node: SimNode; at: number; queue: number };
  const gone = frames.findIndex(({ nodes: now }, i) => i > at && now[node.id].queue < 1);
  if (gone < 0) return leftText(node, frames);
  return `Up to ${count(queue)} waited in ${nameOf(node.id)}, gone by ${clock(gone + 1)}.`;
}

// Who got the requests of a cache that was down.
function insteadText({ nodes, edges }: SimGraph, cache: SimNode, nameOf: (id: string) => string) {
  if (!cache.passesOn || cache.hitRatio === 0) return "";
  const behind = edges.filter((edge) => edge.source === cache.id && edge.share > 0 && !isAsyncEdge(edge, cache));
  const names = nodes.filter(({ id }) => behind.some(({ target }) => target === id)).map(({ id }) => nameOf(id));
  return names.length === 1 ? `${names[0]} answered its requests in the meantime.` : "";
}

// How much longer the slowest answers took while something was slow.
function slowerText({ nodes }: SimGraph, frames: Frame[], id: string) {
  const from = frames.findIndex((frame) => frame.nodes[id].slow);
  const until = frames.findLastIndex((frame) => frame.nodes[id].slow) + 1;
  const slowest = (some: Frame[]) =>
    Math.max(0, ...some.flatMap((frame) =>
      nodes.filter(({ role }) => role === "source").map((node) => estimateNodeLatency(frame.nodes[node.id])?.p99 ?? 0),
    ));
  const before = slowest(frames.slice(0, from));
  const then = slowest(frames.slice(from, until));
  if (before === 0 || then < before * 1.1) return "";
  return `The slowest 1% of answers took ${formatLatency(then)}, instead of ${formatLatency(before)}.`;
}

// Parts of the design that the run says nothing about.
function untestedText(graph: SimGraph, nameOf: (id: string) => string) {
  const parts = untestedIn(graph);
  if (!parts.length) return "";
  const [first] = parts;
  return parts.length === 1
    ? `No traffic gets to ${nameOf(first.id)}, so it isn't tested.`
    : `No traffic gets to ${parts.length} components, so they aren't tested.`;
}

// Says how it got through, because "nothing is wrong" explains nothing.
export function calmOf(
  { graph, frames }: { graph: SimGraph; frames: Frame[] },
  nameOf: (id: string) => string,
): Calm {
  if (frames.every(({ totals }) => totals.generated === 0)) {
    return { title: "No traffic is sent", why: "Send some to see what this design does with it." };
  }
  const line = longestText(graph, frames, nameOf);
  const hit = graph.nodes.filter(({ id }) => frames.some(({ nodes }) => nodes[id].down || nodes[id].lost || nodes[id].slow));
  if (hit.length === 0) {
    const why = [untestedText(graph, nameOf), line].filter(Boolean).join(" ");
    return { title: "Everything keeps up", why: why || "Every request was answered." };
  }
  const [first] = hit;
  const whole = frames.some(({ nodes }) => nodes[first.id].down);
  const slow = frames.find(({ nodes }) => nodes[first.id].slow)?.nodes[first.id].slow;
  const state = whole ? "is down" : slow ? `is ${timesSlower(slow)}` : "loses a copy";
  const title =
    hit.length > 1
      ? `Nothing is lost while ${hit.length} components are hit`
      : `Nothing is lost ${whole || slow ? "while" : "when"} ${nameOf(first.id)} ${state}`;
  const instead =
    hit.length > 1 ? "" : whole ? insteadText(graph, first, nameOf) : slow ? slowerText(graph, frames, first.id) : "";
  const nothing = slow && hit.length === 1 ? "Answers took about as long as before." : "Every request was answered.";
  return { title, why: [instead, line].filter(Boolean).join(" ") || nothing };
}
