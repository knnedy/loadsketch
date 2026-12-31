import type { Frame, NodeFrame, SimGraph } from "./types";

const VISIBLE_RATE = 0.5;

// Whether requests that pass through here fail, wherever that happens.
export const isHurt = (now: NodeFrame | undefined) =>
  !!now && now.offered * (1 - now.success) >= VISIBLE_RATE;

// How many of its requests get no answer, for whoever sends them.
export function failingShare(now: NodeFrame): string {
  if (!isHurt(now)) return "";
  const share = (1 - now.success) * 100;
  return `${share < 1 ? "<1" : Number(share.toPrecision(2))}% fail`;
}

// How far each link and component is from where it broke, going back along the
// calls that fail: the link into it is 1, its caller 2, the link into that 3.
export function damageFrom(ids: string[], graph: SimGraph, frame: Frame | undefined) {
  const steps = new Map(ids.map((id) => [id, 0]));
  if (!frame) return steps;
  const reached = [...ids];
  for (const at of reached) {
    const step = steps.get(at)!;
    for (const { id, source, target } of graph.edges) {
      if (target !== at || steps.has(id) || !(frame.edges[id]?.failed >= VISIBLE_RATE)) continue;
      steps.set(id, step + 1);
      if (steps.has(source)) continue;
      steps.set(source, step + 2);
      reached.push(source);
    }
  }
  return steps;
}
