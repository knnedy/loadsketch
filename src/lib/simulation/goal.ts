import { isAsyncEdge } from "./graph";
import { mixture, shareWithin } from "./latency-estimate";
import type { Frame, NodeFrame, SimGraph, SimNode } from "./types";

// What a design has to do: this many of a hundred requests answered in time.
export interface Goal {
  percent: number;
  ms: number;
}

export const USUAL_GOAL: Goal = { percent: 99, ms: 300 };
export const LEAST_PERCENT = 80;
// Averages can't promise that nothing is ever late.
export const MOST_PERCENT = 99.9;
export const LEAST_MS = 10;
export const MOST_MS = 60_000;

const between = (value: unknown, min: number, max: number) =>
  typeof value === "number" && value >= min && value <= max;

// Treats input as untrusted, and gives nothing for what isn't a goal.
export function goalOf(raw: unknown): Goal | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { percent, ms } = raw as Record<string, unknown>;
  if (!between(percent, LEAST_PERCENT, MOST_PERCENT) || !between(ms, LEAST_MS, MOST_MS)) return null;
  return { percent: Math.round((percent as number) * 10) / 10, ms: Math.round(ms as number) };
}

export type Verdict = "met" | "missed" | "close";

export interface GoalResult {
  verdict: Verdict;
  // Parts of all requests, which add up to 1.
  inTime: number;
  late: number;
  lost: number;
  // What a short burst could fill up, when that is more than what goes wrong here.
  tight: string | null;
}

// How far a run can be off, from the comparison with every request followed:
// times by this factor, and what is lost by a tenth and one in 2,000.
const TIMES_OFF = 1.3;
const LOST_OFF = 0.1;
// What is lost because callers give up is harder to get right.
const GIVEN_UP_OFF = 0.5;
const LEAST_OFF = 0.0005;
// Close to full, short bursts decide how long the line gets.
const NEARLY_FULL = 0.9;
const BUSY_TIMES_OFF = 3;
const FULL = 0.999;
// And how much more is lost than a formula for one line says.
const SPILLED_OFF = 1.5;

// The part that finds the line full when requests come in bunches, which averages
// don't show: a line of one server, for when all of its workers are taken.
function spilled({ capacity, instances, latencyMs, buffer }: SimNode, busy: number) {
  if (!(busy > 0) || !Number.isFinite(capacity)) return 0;
  const workers = Math.max(1, Math.round((capacity * instances * latencyMs) / 1000));
  const allTaken = busy ** (Math.sqrt(2 * (workers + 1)) - 1);
  if (busy >= 1) return 1 / (buffer + 1);
  return (allTaken * (1 - busy) * busy ** buffer) / (1 - busy ** (buffer + 1));
}

// What clients wait for. What is handed off to a queue doesn't hold them up.
function waitedFor({ nodes, edges }: SimGraph) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const found = new Set(nodes.filter(({ role }) => role === "source").map(({ id }) => id));
  for (const id of found) {
    for (const edge of edges) {
      if (edge.source === id && edge.share > 0 && !isAsyncEdge(edge, byId.get(id))) found.add(edge.target);
    }
  }
  return nodes.filter(({ id, role }) => role !== "source" && found.has(id));
}

// Whether a run reaches the goal, over all its requests from every client. A lost
// one counts against it. Null when nothing was sent.
export function checkGoal(frames: Frame[], graph: SimGraph, { percent, ms }: Goal): GoalResult | null {
  const clients = graph.nodes.filter(({ role }) => role === "source").map(({ id }) => id);
  let sent = 0;
  let answered = 0;
  const waits = waitedFor(graph);
  // Once callers give up on something that is nearly full, one burst can keep it down.
  const givesUp = ({ id }: SimNode, { latencyMs, latencyVariance, latencyGroups }: NodeFrame) => {
    const times = { mean: latencyMs, variance: latencyVariance, groups: latencyGroups };
    return graph.edges.some(
      ({ target, timeoutMs }) =>
        target === id && timeoutMs > 0 && shareWithin(times, timeoutMs / BUSY_TIMES_OFF) < 1 - LEAST_OFF,
    );
  };
  const done = { early: 0, inTime: 0, latest: 0 };
  const bursts = new Map<string, number>();
  const unsure = (id: string, amount: number) => bursts.set(id, (bursts.get(id) ?? 0) + amount);
  for (const { nodes, totals } of frames) {
    sent += totals.generated;
    if (!(totals.goodput > 0)) continue;
    answered += totals.goodput;
    const times = mixture(
      clients.map((id) => {
        const { offered = 0, success = 0, latencyMs = 0, latencyVariance = 0, latencyGroups } = nodes[id] ?? {};
        return {
          weight: offered * success,
          moments: { mean: latencyMs, variance: latencyVariance, groups: latencyGroups },
        };
      }),
    );
    // The part of the requests that goes through something nearly full.
    let busy = 0;
    let tips = { id: "", part: 0 };
    for (const node of waits) {
      const { offered = 0, utilization = 0 } = nodes[node.id] ?? {};
      const part = Math.min(1, offered / totals.generated);
      if (utilization >= NEARLY_FULL) busy = Math.max(busy, part);
      if (utilization >= NEARLY_FULL && utilization < FULL && givesUp(node, nodes[node.id]) && part > tips.part) {
        tips = { id: node.id, part };
      }
      unsure(node.id, totals.goodput * part * spilled(node, utilization) * SPILLED_OFF);
    }
    if (tips.part > 0) unsure(tips.id, totals.goodput * tips.part);
    const within = (factor: number, busyFactor: number) =>
      (1 - busy) * shareWithin(times, ms * factor) + (busy > 0 ? busy * shareWithin(times, ms * busyFactor) : 0);
    done.early += totals.goodput * within(1 / TIMES_OFF, 1 / BUSY_TIMES_OFF);
    done.inTime += totals.goodput * shareWithin(times, ms);
    done.latest += totals.goodput * within(TIMES_OFF, BUSY_TIMES_OFF);
  }
  if (!(sent > 0)) return null;
  const lost = Math.max(0, 1 - answered / sent);
  const inTime = Math.min(done.inTime / sent, 1 - lost);
  const lostOff = graph.edges.some(({ timeoutMs }) => timeoutMs > 0) ? GIVEN_UP_OFF : LOST_OFF;
  const off = LEAST_OFF + lostOff * lost;
  // Bursts only ever lose more than an average does.
  const [tightest] = [...bursts].sort((a, b) => b[1] - a[1]);
  const burst = [...bursts.values()].reduce((sum, amount) => sum + amount, 0) / sent;
  const needed = percent / 100;
  const verdict =
    done.early / sent - off - burst >= needed ? "met" : done.latest / sent + off < needed ? "missed" : "close";
  const tight = tightest && burst > 1 - inTime ? tightest[0] : null;
  return { verdict, inTime, late: Math.max(0, 1 - lost - inTime), lost, tight };
}
