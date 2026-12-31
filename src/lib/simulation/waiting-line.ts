import type { SimNode, SimState, WaitingCohort } from "./types";

const MIN_COHORT_VOLUME = 1e-12;

export interface Settled {
  served: number;
  overflow: number;
  evicted: number;
  expired: number;
  queue: number;
  cohorts: WaitingCohort[] | null;
}

// Decides how much is served, given what is already waiting and what arrives.
export type Serve = (kept: number, arrivals: number) => number;

function volumeOf(cohorts: WaitingCohort[]): number {
  let total = 0;
  for (const cohort of cohorts) total += cohort.volume;
  return total;
}

function trimTail(cohorts: WaitingCohort[], amount: number) {
  let cut = amount;
  while (cut > MIN_COHORT_VOLUME && cohorts.length > 0) {
    const last = cohorts[cohorts.length - 1];
    const take = Math.min(last.volume, cut);
    last.volume -= take;
    cut -= take;
    if (last.volume <= MIN_COHORT_VOLUME) cohorts.pop();
  }
}

// A node with no timeout only needs the total waiting.
export function settleScalar(
  node: SimNode,
  state: SimState,
  arrivals: number,
  serve: Serve,
): Settled {
  const held = state.queues[node.id] ?? 0;
  const kept = Math.min(held, node.buffer + (state.extra[node.id] ?? 0));
  const demand = kept + arrivals;
  const served = serve(kept, arrivals);
  return {
    served,
    overflow: Math.min(arrivals, Math.max(0, demand - served - node.buffer)),
    evicted: held - kept,
    expired: 0,
    queue: Math.min(demand - served, Math.max(node.buffer, kept - served)),
    cohorts: null,
  };
}

// A node with a timeout keeps its line as batches by arrival tick, oldest
// first. Batches that have waited the full timeout give up before service.
export function settleCohorts(
  node: SimNode,
  state: SimState,
  nextTick: number,
  arrivals: number,
  serve: Serve,
  limit: number,
): Settled {
  const stored = state.waiting[node.id];
  const seed = state.queues[node.id] ?? 0;
  let cohorts: WaitingCohort[] = stored
    ? stored.map((cohort) => ({ ...cohort }))
    : seed > MIN_COHORT_VOLUME
      ? [{ tick: state.tick, volume: seed }]
      : [];

  let first = 0;
  let expired = 0;
  while (
    first < cohorts.length &&
    nextTick - 1 - cohorts[first].tick >= limit
  ) {
    expired += cohorts[first].volume;
    first++;
  }
  cohorts = cohorts.slice(first);

  const held = volumeOf(cohorts);
  const kept = Math.min(held, node.buffer + (state.extra[node.id] ?? 0));
  trimTail(cohorts, held - kept);

  if (arrivals > 0) cohorts.push({ tick: nextTick, volume: arrivals });
  const demand = kept + arrivals;
  const served = serve(kept, arrivals);

  let remaining = served;
  let head = 0;
  while (remaining > 0 && head < cohorts.length) {
    const cohort = cohorts[head];
    const take = Math.min(cohort.volume, remaining);
    cohort.volume -= take;
    remaining -= take;
    if (cohort.volume <= MIN_COHORT_VOLUME) head++;
    else break;
  }
  cohorts = cohorts.slice(head);

  const overflow = Math.min(
    arrivals,
    Math.max(0, demand - served - node.buffer),
  );
  trimTail(cohorts, overflow);

  return {
    served,
    overflow,
    evicted: held - kept,
    expired,
    queue: Math.min(demand - served, Math.max(node.buffer, kept - served)),
    cohorts,
  };
}
