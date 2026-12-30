import { mostCopies, scales } from "./autoscale";
import { formatRateCompact } from "./capacity";
import type { Frame, NodeFrame, SimGraph, SimNode } from "./types";

// How a component added copies, told as what happened and when.
export interface GrowthStep {
  second: number;
  text: string;
  tone: "hot" | "ok" | "plain";
}

export interface Growth {
  id: string;
  steps: GrowthStep[];
}

export interface Caption {
  text: string;
  tone: GrowthStep["tone"];
  copies: number;
  starting: number;
}

const VISIBLE_RATE = 0.5;
// How long the news of a new number of copies stays up.
const NEWS_S = 15;

const refuses = (now: NodeFrame) => now.dropped + now.timedOut >= VISIBLE_RATE;
const ready = (now: NodeFrame) => now.copies ?? 0;
const rate = (value: number) => `${formatRateCompact(value)}/s`;
const running = (value: number) =>
  value === 1 ? "1 copy is running" : `${value} copies are running`;

export function growthOf(graph: SimGraph, frames: Frame[], first?: string): Growth | null {
  const grown = graph.nodes
    .filter(scales)
    .map((node) => ({
      node,
      most: Math.max(...frames.map(({ nodes }) => ready(nodes[node.id]))),
    }))
    .filter(({ node, most }) => most > node.instances)
    .sort(
      (a, b) =>
        Number(b.node.id === first) - Number(a.node.id === first) ||
        b.most - b.node.instances - (a.most - a.node.instances),
    )[0];
  if (!grown) return null;
  const { node, most } = grown;
  return { id: node.id, steps: stepsOf(node, most, frames.map(({ nodes }) => nodes[node.id])) };
}

function stepsOf(node: SimNode, most: number, line: NodeFrame[]): GrowthStep[] {
  const steps: GrowthStep[] = [];
  const add = (index: number, tone: GrowthStep["tone"], text: string) =>
    steps.push({ second: index + 1, tone, text });

  const asked = line.findIndex((now) => (now.starting ?? 0) > 0);
  const joined = line.findIndex((now) => ready(now) > node.instances);
  const lost = line.findIndex(refuses);
  const start = asked < 0 ? joined : asked;
  const early = lost >= 0 && lost < joined;
  if (early) {
    const { offered } = line[lost];
    add(lost, "hot", `${rate(offered)} arrive, but ${node.instances === 1 ? "1 copy handles" : `${node.instances} copies handle`} ${rate(node.capacity * node.instances)}. Requests are lost.`);
  }
  const added = asked < 0 ? ready(line[joined]) - node.instances : line[asked].starting!;
  const wait = asked < 0 ? "" : ` ${added === 1 ? "It needs" : "They need"} ${node.startupS} seconds to start.`;
  const why = asked >= 0 && line[asked].lost ? "Some of its copies are down, so it adds" : early ? "It notices and adds" : "It is getting busy, so it adds";
  add(start, "plain", `${why} ${added} more ${added === 1 ? "copy" : "copies"}.${wait}`);

  // Traffic that went away by itself is not the same as keeping up with it.
  const least = node.capacity * node.instances;
  const enough = line.findIndex(
    (now, i) => i >= joined && !refuses(now) && (!early || now.offered > least),
  );
  if (asked >= 0 && enough >= 0) {
    add(enough, "ok", `${running(ready(line[enough]))}. ${early ? "It keeps up again." : "Nothing is lost."}`);
  }
  const peak = line.findIndex((now) => ready(now) === most);
  if (enough < 0) {
    const limit = most >= mostCopies(node) ? ", the most it may have" : "";
    add(peak, "hot", `${running(most)}${limit}. Still not enough.`);
  } else if (peak > enough) {
    add(peak, "plain", `It grows to ${most} copies, to have some room.`);
  }
  const end = ready(line[line.length - 1]);
  const last = line.findLastIndex((now) => ready(now) > end);
  if (end < most && last >= 0) {
    add(last + 1, "plain", `It is quiet again, so it goes back to ${end === 1 ? "1 copy" : `${end} copies`}.`);
  }
  return steps;
}

// What to say beside a component at one moment, or nothing when all is calm.
export function captionAt(node: SimNode, id: string, frames: Frame[], second: number): Caption | null {
  const at = (index: number) => frames[index]?.nodes[id];
  const now = at(second - 1);
  if (!scales(node) || !now?.copies || now.down) return null;
  const copies = now.copies;
  const starting = now.starting ?? 0;
  const full = refuses(now);
  const say = (tone: Caption["tone"], text: string) => ({ tone, text, copies, starting });

  if (starting > 0) {
    const next = frames.findIndex((_, i) => i >= second && ready(at(i)) > ready(at(i - 1)));
    const when = next < 0 ? "" : `, ready in ${next + 1 - second} s`;
    return say(full ? "hot" : "plain", `${full ? "Too busy" : "Getting busy"}. Starting ${starting} more${when}`);
  }
  if (full) {
    return say(
      "hot",
      copies >= mostCopies(node)
        ? `Too busy, and ${copies} is the most it may have`
        : "Too busy. It hasn't noticed yet",
    );
  }
  for (let i = second - 1; i > 0 && i > second - 1 - NEWS_S; i--) {
    const change = ready(at(i)) - ready(at(i - 1));
    if (change > 0) return say("ok", `${running(copies)}. It keeps up`);
    if (change < 0 && now.lost) return null;
    if (change < 0) return say("plain", `Quiet again. Back to ${copies}`);
  }
  return null;
}
