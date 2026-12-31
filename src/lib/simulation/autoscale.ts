import type { Fleet, SimNode } from "./types";

// The rules Kubernetes uses unless told otherwise. See docs/adr/0004-autoscaling.md.
export const CHECK_S = 15;
const TOLERANCE = 0.1;
const MOST_ADDED = 4;

export const SCALING = {
  // The most copies, or 0 for a fixed number.
  maxInstances: 0,
  // These three are our estimates. Kubernetes waits 300 seconds to remove
  // copies, as long as a whole run.
  targetBusy: 0.7,
  startupS: 30,
  quietS: 60,
};

export const scales = (node: SimNode) =>
  node.maxInstances > 0 && node.role === "service" && Number.isFinite(node.capacity);

// The number set by hand is the least, so the most can't be under it.
export const mostCopies = (node: SimNode) =>
  Math.max(node.instances, node.maxInstances);

export const freshFleet = (node: SimNode): Fleet => ({
  ready: node.instances,
  starting: [],
  busy: 0,
  wanted: [],
});

const startingIn = ({ starting }: Fleet) =>
  starting.reduce((sum, { count }) => sum + count, 0);

// Copies that have finished starting join in at the start of a tick.
export function wake(fleet: Fleet, tick: number): Fleet {
  const awake = fleet.starting.filter(({ due }) => due <= tick);
  if (awake.length === 0) return fleet;
  return {
    ...fleet,
    ready: fleet.ready + awake.reduce((sum, { count }) => sum + count, 0),
    starting: fleet.starting.filter(({ due }) => due > tick),
  };
}

// Newest first, because a copy that hasn't started does nothing yet.
function remove(fleet: Fleet, amount: number): Fleet {
  let left = amount;
  const starting = [...fleet.starting];
  while (left > 0 && starting.length > 0) {
    const last = starting.pop()!;
    const cut = Math.min(left, last.count);
    left -= cut;
    if (last.count > cut) starting.push({ ...last, count: last.count - cut });
  }
  return { ...fleet, starting, ready: fleet.ready - left };
}

// Copies that were down are back. Others may have taken their place, and it never has
// more than its most.
export function rejoin(node: SimNode, fleet: Fleet, count: number): Fleet {
  const joined = { ...fleet, ready: fleet.ready + count };
  const over = joined.ready + startingIn(joined) - mostCopies(node);
  return over > 0 ? remove(joined, over) : joined;
}

// Called at the end of each tick with how busy the ready copies were, from 0
// to 1. Every 15 seconds it decides how many copies there should be.
export function review(
  node: SimNode,
  fleet: Fleet,
  tick: number,
  busy: number,
  ticksPerSecond: number,
): Fleet {
  const every = CHECK_S * ticksPerSecond;
  const next = { ...fleet, busy: fleet.busy + busy / every };
  if (tick % every !== 0) return next;

  const current = fleet.ready + startingIn(fleet);
  // Copies still starting count as idle, so this only looks at the ready ones.
  const needed = Math.ceil((fleet.ready * next.busy) / node.targetBusy - 1e-9);
  const close = Math.abs(next.busy / node.targetBusy - 1) <= TOLERANCE;
  const copies = Math.min(
    mostCopies(node),
    Math.max(node.instances, close ? current : needed),
  );
  const oldest = tick - node.quietS * ticksPerSecond;
  const wanted = [
    ...fleet.wanted.filter((item) => item.tick > oldest),
    { tick, copies },
  ];
  const checked = { ...next, busy: 0, wanted };

  // Fewer than the least means that some of them went down.
  if (copies > current && (next.busy > node.targetBusy || current < node.instances)) {
    const added = Math.min(copies - current, Math.max(current, MOST_ADDED));
    const due = tick + 1 + Math.round(node.startupS * ticksPerSecond);
    return { ...checked, starting: [...fleet.starting, { due, count: added }] };
  }
  // It removes copies only down to the most it wanted in the quiet time.
  const lowest = Math.max(...wanted.map((item) => item.copies));
  return lowest < current ? remove(checked, current - lowest) : checked;
}

export const copiesIn = (fleet: Fleet) => ({
  copies: fleet.ready,
  starting: startingIn(fleet),
});
