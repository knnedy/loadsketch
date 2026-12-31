import type { LatencyHop, LatencySummary } from "./summary";

// With less than this share spent waiting, more room makes no real difference.
export const SOME_WAITING = 0.2;
const MOSTLY_WAITING = 0.5;

export interface Slowness {
  slowest: LatencyHop;
  why: string;
}

export const waitOf = ({ ownMs, workMs }: LatencyHop) => Math.max(0, ownMs - workMs);

// The step a request spends the most time at, and whether room would help.
export function slownessOf(latency: LatencySummary | null | undefined): Slowness | null {
  if (!latency?.path.length) return null;
  const slowest = latency.path.reduce((most, hop) => (hop.ownMs > most.ownMs ? hop : most));
  const waiting = waitOf(slowest) / slowest.ownMs;
  const busy = `It is ${Math.round(slowest.utilization * 100)}% busy`;
  const why =
    waiting >= MOSTLY_WAITING
      ? `Most of that is waiting for a turn. ${busy}, so more room would make it faster.`
      : waiting >= SOME_WAITING
        ? `Part of that is waiting for a turn. ${busy}, so more room would help a little.`
        : "That is the time it needs for each request. More room wouldn’t make it faster.";
  return { slowest, why };
}
