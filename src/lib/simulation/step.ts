import {
  ZERO,
  constant,
  exponential,
  sum,
  waitForWorker,
  within,
  type Moments,
} from "./latency-estimate";
import {
  ALL_NEW,
  failedOf,
  follow,
  holds,
  knownAt,
  Mix,
  partsIn,
  partsOf,
  type Followed,
  type Group,
  type More,
  type Usual,
} from "./again";
import { copiesIn, freshFleet, rejoin, review, scales, wake } from "./autoscale";
import { answering, emptied, fill } from "./cache";
import { lose, missedPart, noticingOf, readersOf, readingAfter, sharesReads, without, worthOf } from "./copies";
import { isAsyncEdge, isLooped } from "./graph";
import { messagesIn, planHandover } from "./handover";
import { check, sharedAmong, watchedIn } from "./health";
import { heldAfter, mostToStart, placesOf } from "./hold";
import { pressureOn, waitsFor, type Now, type Pressure, type Waits } from "./pressure";
import {
  DONE,
  REFUSED,
  after,
  givingUp,
  latencyOf,
  oneOf,
  together,
  withRetries,
  type Outcome,
} from "./outcome";
import type {
  BreakerState,
  CallTimes,
  Check,
  EdgeFrame,
  Fleet,
  Frame,
  Loss,
  NodeFrame,
  RetryEntry,
  SimEdge,
  SimGraph,
  SimNode,
  SimState,
  WaitingCohort,
} from "./types";
import { settleCohorts, settleScalar, type Serve } from "./waiting-line";

export const DT = 0.1;

// How long things take is measured every fifth tick. It changes slowly, and it
// is the most work of all.
const MEASURE_TICKS = 5;
const IN_TIME: CallTimes = { good: 1, bad: 1, failMs: 0 };

// A limit on retries looks back about ten seconds, as Finagle's does.
const KEPT = 1 - DT / 10;

const MIN_RETRY_VOLUME = 1e-9;
const MIN_ATTEMPTS = 1e-9;
// Rounding aside, all it can do is asked of it.
const FULL = 0.999;

// Loops through components with no capacity limit can multiply forever. This
// keeps the volume finite, far above any rate a real component accepts.
const MAX_LOOP_VOLUME = 1e12;

// A closed breaker watches a smoothed failure share, about a 0.5 s time
// constant. A half-open one lets a tenth of the calls through for one
// simulated second and then decides.
export const BREAKER_SMOOTHING = 0.2;
export const HALF_OPEN_TICKS = 10;
export const PROBE_SHARE = 0.1;

const NO_FAULTS: ReadonlySet<string> = new Set();
const NO_LOSSES: ReadonlyMap<string, number> = new Map();

export interface StepResult {
  state: SimState;
  frame: Frame;
}

interface Pass {
  generated: number;
  arrivals: number;
  // The part of `arrivals` that came from queues.
  read: number;
  admitted: number;
  served: number;
  dropped: number;
  limited: number;
  unavailable: number;
  down: boolean;
  // What it handled itself, without what went past it.
  own: number;
  // The part it answers itself, and the part it fails by itself, right now. For
  // new requests it can answer more of them than for those tried again.
  hits: number;
  answers: number;
  groups: Group[];
  failRate: number;
  timedOut: number;
  timeoutShare: number;
  queue: number;
  capacity: number;
  // What it can really start in a second, with the places it has.
  pace: number;
  holdS: number;
  held: number;
  places: number;
  admission: number;
  utilization: number;
  // What gets past the rate limit, a second.
  load: number;
  maxWait: number;
  pressed: number;
}

export function createState(): SimState {
  return {
    tick: 0,
    queues: {},
    retries: {},
    spare: {},
    allowed: {},
    waiting: {},
    breakers: {},
    tokens: {},
    looped: {},
    handed: {},
    behind: {},
    extra: {},
    fleets: {},
    filled: {},
    losses: {},
    reading: {},
    checks: {},
    held: {},
    holds: {},
    bare: {},
    arrived: {},
    started: {},
    calls: {},
  };
}

// Each retry waits twice as long as the one before it, and never less than
// one tick.
export function retryDelayTicks(backoffMs: number, attempt: number): number {
  return Math.max(
    1,
    Math.round((backoffMs * 2 ** (attempt - 1)) / (DT * 1000)),
  );
}

// How many ticks a request may wait before it gives up. 0 means never.
export function timeoutTicks(timeoutMs: number): number {
  return timeoutMs > 0 ? Math.max(1, Math.round(timeoutMs / (DT * 1000))) : 0;
}

// How many ticks a tripped breaker stays open before it probes.
export function breakerCooldownTicks(cooldownMs: number): number {
  return Math.max(1, Math.round(cooldownMs / (DT * 1000)));
}

// The most requests a rate limiter's bucket can hold: the configured burst,
// or one second of the rate, and never less than one tick's refill so the
// limiter can always admit something.
export function rateBucketSize(rateLimit: number, rateBurst: number): number {
  return Math.max(rateBurst > 0 ? rateBurst : rateLimit, rateLimit * DT);
}

function freshBreaker(mode: BreakerState["mode"] = "closed"): BreakerState {
  return {
    mode,
    failure: 0,
    until: 0,
    probeTicks: 0,
    probeAttempts: 0,
    probeFailed: 0,
  };
}

function trip(breaker: BreakerState, edge: SimEdge, tick: number) {
  Object.assign(breaker, freshBreaker("open"));
  breaker.until = tick + breakerCooldownTicks(edge.breakerCooldownMs) + 1;
}

// Called once per tick with the attempts that reached the target and the
// share of them that failed. A breaker that trips here blocks from the next
// tick.
function observeBreaker(
  breaker: BreakerState,
  edge: SimEdge,
  attempts: number,
  failShare: number,
  tick: number,
) {
  if (breaker.mode === "closed") {
    if (attempts <= MIN_ATTEMPTS) return;
    breaker.failure += BREAKER_SMOOTHING * (failShare - breaker.failure);
    if (breaker.failure >= edge.breakerThreshold) trip(breaker, edge, tick);
    return;
  }

  if (breaker.mode === "half-open") {
    breaker.probeTicks += 1;
    breaker.probeAttempts += attempts;
    breaker.probeFailed += attempts * failShare;
    if (
      breaker.probeTicks < HALF_OPEN_TICKS ||
      breaker.probeAttempts <= MIN_ATTEMPTS
    ) {
      return;
    }
    const share = breaker.probeFailed / breaker.probeAttempts;
    if (share >= edge.breakerThreshold) trip(breaker, edge, tick);
    else Object.assign(breaker, freshBreaker());
  }
}

function schedule(
  list: RetryEntry[],
  due: number,
  attempt: number,
  volume: number,
  more: More,
) {
  if (!(volume > MIN_RETRY_VOLUME)) return;
  // The latest ones are at the end. An entry can be part of an earlier state, so
  // it is replaced and never changed.
  let at = list.length - 1;
  while (at >= 0 && (list[at].due !== due || list[at].attempt !== attempt)) at--;
  if (at < 0) {
    list.push(more ? { due, attempt, volume, more } : { due, attempt, volume });
    return;
  }
  const before = list[at];
  const all = before.volume + volume;
  const known = more && before.more?.map((was, i) => (was * before.volume + more[i] * volume) / all);
  list[at] = { ...before, volume: all, ...(known && { more: known }) };
}

// Everything a tick needs that only depends on the diagram.
interface Plan {
  order: string[];
  nodes: Map<string, SimNode>;
  outgoing: Map<string, SimEdge[]>;
  weights: Map<string, number>;
  // The part of the requests that takes each link.
  portions: Map<string, number>;
  watched: ReturnType<typeof watchedIn>;
  async: Set<string>;
  looped: Set<string>;
  retried: SimEdge[];
  breakable: SimEdge[];
  retryDelaysMs: Map<string, number[]>;
  scaled: SimNode[];
  // How fast a copy that is down gets noticed, for each component.
  noticing: Map<string, Pick<SimNode, "noticeS" | "returnS">>;
  // Databases with copies, which make it matter what a request does.
  sharing: Set<string>;
  // Requests get past these while they are down.
  passing: Set<string>;
  // Components that can run out of places, and links whose times matter.
  limited: Set<string>;
  // What each of those waits for, and everything that is part of that.
  waits: Map<string, Waits>;
  counted: Set<string>;
  timed: SimEdge[];
  // Edges that leave a queue, by the queue and by who reads from it.
  readers: Map<string, SimEdge[]>;
  reads: Map<string, SimEdge[]>;
  // Where it matters that a request is tried again, so it is known what it asks for.
  followed: Map<string, Followed>;
}

// Graphs are replaced, never changed, so a plan stays right for its graph.
const plans = new WeakMap<SimGraph, Plan>();

function planFor(graph: SimGraph, order: string[]): Plan {
  const known = plans.get(graph);
  if (known && known.order === order) return known;

  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const position = new Map(order.map((id, index) => [id, index]));
  const outgoing = new Map<string, SimEdge[]>(
    graph.nodes.map((node) => [node.id, []]),
  );
  const plan: Plan = {
    order,
    nodes,
    outgoing,
    weights: new Map(),
    portions: new Map(),
    watched: watchedIn(graph),
    async: new Set(),
    looped: new Set(),
    retried: [],
    breakable: [],
    retryDelaysMs: new Map(),
    scaled: graph.nodes.filter(scales),
    noticing: new Map(),
    sharing: new Set(graph.nodes.filter(sharesReads).map(({ id }) => id)),
    passing: new Set(),
    limited: new Set(),
    waits: new Map(),
    counted: new Set(),
    timed: [],
    readers: new Map(),
    reads: new Map(),
    followed: new Map(),
  };

  for (const edge of graph.edges) {
    outgoing.get(edge.source)?.push(edge);
    if (nodes.get(edge.source)?.role === "queue" && edge.share > 0) {
      const add = (map: Map<string, SimEdge[]>, id: string) =>
        map.set(id, [...(map.get(id) ?? []), edge]);
      add(plan.readers, edge.source);
      add(plan.reads, edge.target);
    }
    if (isLooped(edge, position)) plan.looped.add(edge.id);
    if (isAsyncEdge(edge, nodes.get(edge.source))) {
      plan.async.add(edge.id);
      continue;
    }
    if (edge.breakerThreshold > 0) plan.breakable.push(edge);
    if (edge.retries > 0 || edge.timeoutMs > 0) plan.timed.push(edge);
    if (edge.retries > 0) {
      plan.retried.push(edge);
      plan.retryDelaysMs.set(
        edge.id,
        Array.from(
          { length: edge.retries },
          (_, i) => retryDelayTicks(edge.backoffMs, i + 1) * DT * 1000,
        ),
      );
    }
  }
  for (const [id, edges] of outgoing) {
    const weight = edges.reduce((sum, edge) => sum + edge.share, 0);
    const splits = nodes.get(id)!.fanout === "split";
    plan.weights.set(id, weight);
    for (const { id: link, share } of edges) {
      plan.portions.set(link, !splits ? share : weight > 0 ? share / weight : 0);
    }
  }

  const callers = new Map<string, SimNode[]>();
  for (const { source, target, share } of graph.edges) {
    const caller = nodes.get(source);
    if (caller && share > 0) callers.set(target, [...(callers.get(target) ?? []), caller]);
  }
  for (const node of graph.nodes) {
    plan.noticing.set(node.id, noticingOf(node, callers.get(node.id) ?? []));
    const goesOn = outgoing.get(node.id)!.some(({ id, share }) => share > 0 && !plan.async.has(id));
    if (node.passesOn && goesOn) plan.passing.add(node.id);
  }

  // Its own work never needs more places than capacity x latency.
  for (const node of graph.nodes) {
    if (!Number.isFinite(placesOf(node, 1))) continue;
    const calls = outgoing.get(node.id)!.some((edge) => edge.share > 0 && !plan.async.has(edge.id));
    const own = (node.capacity * node.latencyMs) / 1000;
    if (calls || node.atOnce < own * (1 - 1e-9)) plan.limited.add(node.id);
    if (!calls) continue;
    const waits = waitsFor(node, order, nodes, outgoing, ({ id }) => !plan.async.has(id) && !plan.looped.has(id));
    plan.waits.set(node.id, waits);
    for (const { id } of waits.nodes) plan.counted.add(id);
  }

  const again = new Set(plan.retried.map(({ target }) => target));
  const waitedFor = (id: string) =>
    outgoing.get(id)!.filter((edge) => edge.share > 0 && !plan.async.has(edge.id) && !plan.looped.has(edge.id));
  for (const id of again) for (const { target } of waitedFor(id)) again.add(target);
  for (let i = order.length - 1; i >= 0; i--) {
    if (!again.has(order[i])) continue;
    const found = follow(nodes.get(order[i])!, waitedFor(order[i]), plan.followed);
    if (found) plan.followed.set(order[i], found);
  }

  plans.set(graph, plan);
  return plan;
}

// How often each fact holds for new requests, from the last node back.
function usualOf(plan: Plan, passes: Map<string, Pass>): Map<string, Usual> {
  const usual = new Map<string, Usual>();
  if (plan.followed.size === 0) return usual;
  for (let i = plan.order.length - 1; i >= 0; i--) {
    const id = plan.order[i];
    const at = plan.followed.get(id);
    const pass = passes.get(id);
    if (!at || !pass) continue;
    const often: Usual = new Array(at.facts.length).fill(0);
    if (at.own >= 0) often[at.own] = pass.answers;
    for (const edge of at.edges) {
      const need = at.needs.get(edge.id);
      if (need !== undefined) often[need] = edge.share;
      const there = usual.get(edge.target);
      at.below.get(edge.id)?.forEach((here, k) => (often[here] = there?.[k] ?? 0));
    }
    usual.set(id, often);
  }
  return usual;
}

// How often a request to each node ends well, worked out from the last node back.
// This decides what happens next. Times come after.
function successes(
  plan: Plan,
  passes: Map<string, Pass>,
  usual: Map<string, Usual>,
  gateOf: (edge: SimEdge) => number,
  portionOf: (edge: SimEdge) => number,
  callTimes: Record<string, CallTimes>,
  allowed: Record<string, number>,
) {
  const { order, nodes, outgoing, followed } = plan;
  const ok = new Map<string, number>();
  // The same for each kind of request.
  const kinds = new Map<string, number[]>();
  // The same for everything it calls.
  const fetched = new Map<string, number>();
  const callOver = (edge: SimEdge, there: number, inTime: number) => {
    const fails = 1 - gateOf(edge) * there * inTime;
    const again = allowed[edge.id] ?? 1;
    if (again >= 1) return edge.retries > 0 ? 1 - fails ** (edge.retries + 1) : 1 - fails;
    let good = 1 - fails;
    for (let i = 0; i < edge.retries; i++) good = 1 - fails + fails * again * good;
    return good;
  };
  const callAs = (edge: SimEdge, kind: number) => {
    const times = callTimes[edge.id];
    return callOver(
      edge,
      kinds.get(edge.target)?.[kind] ?? ok.get(edge.target) ?? 1,
      times?.kinds?.[kind]?.good ?? times?.good ?? 1,
    );
  };
  const callAny = (edge: SimEdge) => {
    if (plan.async.has(edge.id)) return 1;
    const at = followed.get(edge.target);
    if (!at || !kinds.has(edge.target)) return callAs(edge, 0);
    const parts = partsOf(at, usual.get(edge.target)!, undefined);
    return parts.reduce((sum, part, kind) => sum + part * callAs(edge, kind), 0);
  };
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    const node = nodes.get(id);
    const pass = passes.get(id);
    if (!node || !pass) continue;
    const weight = plan.weights.get(id) ?? 0;
    const splits = node.fanout === "split" && weight > 0;
    const itself = pass.admission * (1 - pass.timeoutShare) * (1 - pass.failRate);
    const at = followed.get(id);
    if (at) {
      const ends = at.kinds.map(({ hit, calls }) => {
        if (hit) return 1;
        let good = splits ? 0 : 1;
        at.edges.forEach((edge, k) => {
          const kind = calls[k];
          if (kind === null) return;
          const works = kind === "any" ? callAny(edge) : callAs(edge, kind);
          if (splits) good += portionOf(edge) * works;
          else good *= kind === "any" ? 1 - edge.share * (1 - works) : works;
        });
        return Math.min(1, Math.max(0, good));
      });
      const share = (parts: number[]) => parts.reduce((sum, part, k) => sum + part * ends[k], 0);
      const often = usual.get(id)!;
      const isNew = partsOf(at, often, undefined);
      const past = isNew.reduce((sum, part, k) => (at.kinds[k].hit ? sum : sum + part), 0);
      const missing = isNew.map((part, k) => (at.kinds[k].hit || past === 0 ? 0 : part / past));
      fetched.set(id, past > 0 ? Math.min(1, share(missing)) : 1);
      kinds.set(id, ends.map((end) => itself * end));
      ok.set(id, Math.min(1, Math.max(0, itself * share(pass.groups === ALL_NEW ? isNew : partsIn(at, often, pass.groups)))));
      continue;
    }
    let calls = splits ? 0 : 1;
    for (const edge of outgoing.get(id) ?? []) {
      if (splits) calls += portionOf(edge) * callAny(edge);
      else if (node.fanout === "all") calls *= 1 - edge.share * (1 - callAny(edge));
    }
    fetched.set(id, Math.min(1, Math.max(0, calls)));
    const handled = pass.hits + (1 - pass.hits) * calls;
    ok.set(id, Math.min(1, Math.max(0, itself * handled)));
  }
  return { ok, fetched, kinds };
}

// How a request to each node ends and how long that takes, and the mean delay
// each node adds by itself.
function endings(
  plan: Plan,
  passes: Map<string, Pass>,
  usual: Map<string, Usual>,
  sentOf: (edge: SimEdge) => Group[],
  gateOf: (edge: SimEdge) => number,
  portionOf: (edge: SimEdge) => number,
  callTimes: Record<string, CallTimes>,
  allowed: Record<string, number>,
) {
  const { order, nodes, outgoing, followed } = plan;
  const outcomes = new Map<string, Outcome>();
  const kinds = new Map<string, Outcome[]>();
  const owns = new Map<string, number>();
  // How one attempt over a link ends, and how long each request takes a place.
  const tries = new Map<string, Outcome>();
  const holds = new Map<string, number>();
  // The part of that spent waiting for a turn somewhere.
  const idle = new Map<string, number>();
  const bares = new Map<string, number>();

  // One call over an edge, with its retries. An open breaker fails it at once.
  // The waits are the whole-tick delays the engine really schedules.
  const callAs = (edge: SimEdge, outcome: Outcome, times: { good: number; bad: number }): [Outcome, Outcome] => {
    const open = gateOf(edge);
    const target = givingUp(outcome, edge.timeoutMs, times);
    const attempt =
      open >= 1
        ? target
        : oneOf([
            { weight: open, outcome: target },
            { weight: 1 - open, outcome: REFUSED },
          ]);
    return [target, withRetries(attempt, plan.retryDelaysMs.get(edge.id) ?? [], allowed[edge.id])];
  };
  // The same for every kind of request it can be, once for each edge.
  const called = new Map<string, Outcome[]>();
  const callsOver = (edge: SimEdge): Outcome[] => {
    const known = called.get(edge.id);
    if (known) return known;
    const times = callTimes[edge.id] ?? IN_TIME;
    const at = followed.get(edge.target);
    const there = at && kinds.get(edge.target);
    const each = (there ?? [outcomes.get(edge.target) ?? DONE]).map((outcome, kind) =>
      callAs(edge, outcome, (there && times.kinds?.[kind]) || times),
    );
    const parts = there ? partsIn(at, usual.get(edge.target)!, sentOf(edge)) : [1];
    tries.set(edge.id, each.length > 1 ? oneOf(each.map(([outcome], kind) => ({ weight: parts[kind], outcome }))) : each[0][0]);
    const all = each.map(([, outcome]) => outcome);
    called.set(edge.id, all);
    return all;
  };
  const callOver = (edge: SimEdge): Outcome => {
    if (plan.async.has(edge.id)) return DONE;
    const all = callsOver(edge);
    if (all.length === 1) return all[0];
    const parts = partsOf(followed.get(edge.target)!, usual.get(edge.target)!, undefined);
    return oneOf(all.map((outcome, kind) => ({ weight: parts[kind], outcome })));
  };
  // A call that only some of the requests need.
  const sometimes = (edge: SimEdge): Outcome =>
    edge.share >= 1
      ? callOver(edge)
      : oneOf([
          { weight: edge.share, outcome: callOver(edge) },
          { weight: 1 - edge.share, outcome: DONE },
        ]);

  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    const node = nodes.get(id);
    const pass = passes.get(id);
    if (!node || !pass) continue;

    const edges = outgoing.get(id) ?? [];
    const weight = plan.weights.get(id) ?? 0;
    const at = followed.get(id);
    const parts = at ? partsIn(at, usual.get(id)!, pass.groups) : [];
    const ways = at?.kinds.map((kind) => {
      if (kind.hit) return DONE;
      const splits = node.fanout === "split";
      const each = at.edges.flatMap((edge, k) => {
        const call = kind.calls[k];
        if (call === null) return [];
        if (call !== "any") return [{ edge, outcome: callsOver(edge)[call] }];
        return [{ edge, outcome: splits ? callOver(edge) : sometimes(edge) }];
      });
      return splits
        ? oneOf(each.map(({ edge, outcome }) => ({ weight: portionOf(edge), outcome })))
        : together(each.map(({ outcome }) => outcome));
    });
    let calls = DONE;
    if (ways) {
      const past = parts.reduce((sum, part, k) => (at!.kinds[k].hit ? sum : sum + part), 0);
      if (past > 0) calls = oneOf(ways.flatMap((outcome, k) => (at!.kinds[k].hit ? [] : [{ weight: parts[k] / past, outcome }])));
    } else if (node.fanout === "all") {
      calls = together(
        edges
          .filter((edge) => edge.share > 0 && !plan.async.has(edge.id))
          .map(sometimes),
      );
    } else if (weight > 0) {
      calls = oneOf(
        edges.map((edge) => ({
          weight: portionOf(edge),
          outcome: callOver(edge),
        })),
      );
    }

    // A node's own delay is its service time plus a wait: for a free worker,
    // or behind the line in its buffer. A killed node refuses at once.
    const lineMs = Math.min(pass.queue / pass.pace, pass.maxWait) * 1000;
    const full = pass.pressed < Infinity && pass.load >= pass.pace * FULL;
    const slowed = pass.pace < pass.capacity;
    const forWorker = waitForWorker({
      capacity: pass.pace,
      latencyMs: slowed ? pass.holdS * 1000 : node.latencyMs,
      utilization: pass.load / pass.pace,
      maxWaitMs: Math.min(node.buffer / pass.pace, pass.pressed / pass.pace, pass.maxWait) * 1000,
    });
    const own: Moments =
      node.role === "queue" || pass.down
        ? ZERO
        : sum(
            exponential(node.latencyMs),
            full || (lineMs > 0 && lineMs >= forWorker.mean * FULL) ? constant(lineMs) : forWorker,
          );
    owns.set(id, own.mean);
    holds.set(id, (node.latencyMs + (1 - pass.hits) * latencyOf(calls).mean) / 1000);
    if (plan.counted.has(id)) {
      let waits = 0;
      for (const edge of edges) {
        if (plan.async.has(edge.id)) continue;
        const one = portionOf(edge) * (idle.get(edge.target) ?? 0);
        waits = node.fanout === "split" ? waits + one : Math.max(waits, one);
      }
      const below = (1 - pass.hits) * waits;
      bares.set(id, holds.get(id)! - below / 1000);
      idle.set(id, own.mean - (own === ZERO ? 0 : node.latencyMs) + below);
    }

    // Refused at once, given up in the line, or handled. What is handled can
    // still fail, here or in the calls it makes.
    const gaveUpMs = pass.timeoutShare > 0 ? pass.maxWait * 1000 : 0;
    const inTime = pass.admission * (1 - pass.timeoutShare);
    const endOf = (next: Outcome) => {
      const handled = after(own, next);
      return oneOf([
        { weight: 1 - pass.admission, outcome: REFUSED },
        {
          weight: pass.admission * pass.timeoutShare,
          outcome: { ok: 0, good: ZERO, bad: constant(gaveUpMs) },
        },
        { weight: inTime * (1 - pass.failRate), outcome: handled },
        {
          weight: inTime * pass.failRate,
          outcome: { ok: 0, good: ZERO, bad: latencyOf(handled) },
        },
      ]);
    };
    if (ways) kinds.set(id, ways.map(endOf));
    outcomes.set(
      id,
      endOf(
        oneOf([
          { weight: pass.hits, outcome: DONE },
          { weight: 1 - pass.hits, outcome: calls },
        ]),
      ),
    );
  }
  return { outcomes, kinds, owns, tries, holds, bares };
}

type Tick = [
  graph: SimGraph,
  order: string[],
  state: SimState,
  loadFactor: number,
  // The ids of killed nodes. A client cannot be killed: a demand outage is a
  // load factor of 0.
  faults?: ReadonlySet<string>,
  // How many copies are down, where some of them still work.
  losses?: ReadonlyMap<string, number>,
];

export const step = (...tick: Tick): StepResult => advance(tick, true);

// The same step without response times in the frame, which are most of the work.
export const count = (...tick: Tick): StepResult => advance(tick, false);

function advance(
  [graph, order, state, loadFactor, killed = NO_FAULTS, losses = NO_LOSSES]: Tick,
  timed: boolean,
): StepResult {
  const factor = Math.max(0, loadFactor);
  const nextTick = state.tick + 1;
  const plan = planFor(graph, order);
  const { nodes, outgoing } = plan;

  // How many copies are ready is settled before the tick starts.
  const fleets = new Map<string, Fleet>();
  for (const node of plan.scaled) {
    fleets.set(node.id, wake(state.fleets[node.id] ?? freshFleet(node), nextTick));
  }
  // Losing the last copy is the same as being down.
  const faults = losses.size > 0 ? new Set(killed) : killed;
  const lossNow = new Map<string, Loss>();
  // The part of a cache's items that just moved to a copy that doesn't have them.
  const emptier = new Map<string, number>();
  // What a copy was working on is gone when it goes down.
  const heldNow = { ...state.held };
  for (const id of new Set([...Object.keys(state.losses), ...losses.keys()])) {
    const node = nodes.get(id);
    if (!node || node.role === "source") continue;
    const before = state.losses[id];
    const was = before?.gone ?? 0;
    const gone = losses.get(id) ?? 0;
    const fleet = fleets.get(id);
    const all = fleet ? fleet.ready + was : node.instances;
    if (gone >= all) {
      (faults as Set<string>).add(id);
      if (before) lossNow.set(id, before);
      continue;
    }
    if (gone > was && heldNow[id]) heldNow[id] *= (all - gone) / (all - was);
    if (fleet && gone > was) fleets.set(id, without(fleet, gone - was));
    if (fleet && gone < was) fleets.set(id, rejoin(node, fleet, was - gone));
    const loss = lose(before, gone, plan.noticing.get(id)!, DT);
    if (loss) lossNow.set(id, loss);
    const moved = Math.abs((loss?.left ?? 0) - (before?.left ?? 0));
    if (moved > 0) emptier.set(id, Math.min(1, moved / all));
  }

  const isDown = (id: string) => {
    const node = nodes.get(id);
    return node !== undefined && node.role !== "source" && faults.has(id);
  };
  const isAsync = (edge: SimEdge) => plan.async.has(edge.id);
  // Down, but its callers go on without it.
  const isPassing = (id: string) => plan.passing.has(id) && isDown(id);

  // Those that are up, and those of them that get requests.
  const upOf = (node: SimNode) =>
    fleets.get(node.id)?.ready ?? node.instances - (lossNow.get(node.id)?.gone ?? 0);
  const copiesOf = (node: SimNode) => {
    const loss = lossNow.get(node.id);
    const used = loss ? Math.max(1, upOf(node) - Math.max(0, loss.left - loss.gone)) : upOf(node);
    return Math.min(used, node.useful);
  };
  const readingNow = new Map<string, number>();
  const readingOf = (node: SimNode) =>
    readingNow.get(node.id) ?? state.reading[node.id] ?? node.reading;
  const capacityOf = (node: SimNode) =>
    node.capacity * worthOf(copiesOf(node), node, readingOf(node));
  const pressure = new Map<string, Pressure>();
  const insides = new Map<string, number>();
  // The most calls that can wait at something, because callers can't send more.
  // Once it is full, that line is all there is to wait for.
  const pressed = new Map<string, number>();
  const holdOf = (node: SimNode) => {
    const hold = state.holds[node.id] ?? node.latencyMs / 1000;
    const { speed } = pressure.get(node.id) ?? { speed: 0 };
    return speed > 0 ? Math.min(hold, placesOf(node, copiesOf(node)) / speed) : hold;
  };
  // The most it can start on this tick, with all its copies or with so many.
  const workOf = (node: SimNode, most = Infinity): number => {
    const copies = copiesOf(node);
    if (most < copies) return (workOf(node) * most) / copies;
    const work = capacityOf(node) * DT;
    if (!plan.limited.has(node.id)) return work;
    const held = heldNow[node.id] ?? 0;
    const { speed, room } = pressure.get(node.id) ?? { speed: Infinity, room: 0 };
    return Math.min(work, Math.max(0, speed * DT + room), mostToStart(held, placesOf(node, copies), holdOf(node), DT));
  };

  // Each breaker is a gate on its edge: closed passes everything, open
  // blocks everything, half-open passes a probing share. Its mode is known
  // at the start of the tick, so the pass stays acyclic.
  const breakerNow = new Map<string, BreakerState>();
  const gate = new Map<string, number>();
  for (const edge of plan.breakable) {
    let current = state.breakers[edge.id]
      ? { ...state.breakers[edge.id] }
      : freshBreaker();
    if (current.mode === "open" && nextTick >= current.until) {
      current = freshBreaker("half-open");
    }
    breakerNow.set(edge.id, current);
    gate.set(
      edge.id,
      current.mode === "closed" ? 1 : current.mode === "open" ? 0 : PROBE_SHARE,
    );
  }
  const gateOf = (edge: SimEdge) => gate.get(edge.id) ?? 1;

  // A load balancer decides who gets requests before the tick starts. While it is
  // down itself it checks nothing.
  const checksNext: Record<string, Check> = {};
  const moved = new Map<string, number>();
  // Where the requests of a link that isn't used go instead.
  const instead = new Map<string, SimEdge[]>();
  for (const { node, edges } of plan.watched) {
    for (const edge of edges) {
      const before = state.checks[edge.id];
      const now = isDown(node.id)
        ? before
        : check(before, isDown(edge.target), node, DT);
      if (now && (now.out || now.ticks > 0)) checksNext[edge.id] = now;
    }
    const isOut = ({ id }: SimEdge) => checksNext[id]?.out ?? false;
    const portions = sharedAmong(edges, isOut);
    if (!portions) continue;
    for (const [id, portion] of portions) moved.set(id, portion);
    const left = edges.filter((edge) => !isOut(edge));
    for (const edge of edges) if (isOut(edge)) instead.set(edge.id, left);
  }
  const portionOf = ({ id }: SimEdge) => moved.get(id) ?? plan.portions.get(id) ?? 0;

  const speeds = new Map<string, number>();
  // Down, it answers at once that it can't, or lets everything past.
  const speedOf = (node: SimNode) => {
    const known = speeds.get(node.id);
    if (known !== undefined) return known;
    const bare = state.bare[node.id] ?? node.latencyMs / 1000;
    const fills = bare > 0 ? placesOf(node, copiesOf(node)) / bare : Infinity;
    const speed = isDown(node.id) ? Infinity : Math.min(capacityOf(node), fills);
    speeds.set(node.id, speed);
    return speed;
  };
  const now: Now = {
    portionOf: (edge) => portionOf(edge) * gateOf(edge),
    sendsOn: (node) => (isDown(node.id) ? Number(isPassing(node.id)) : 1 - answering(node, state.filled[node.id] ?? 1)),
    speedOf,
    lineOf: (id) => state.queues[id] ?? 0,
    cameOf: (id) => state.arrived[id] ?? 0,
    insideOf: (id) => insides.get(id),
  };
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    const waits = plan.waits.get(id);
    if (!waits || isDown(id)) continue;
    const [node] = waits.nodes;
    const bare = state.bare[id] ?? node.latencyMs / 1000;
    const found = pressureOn(waits, placesOf(node, copiesOf(node)), bare, state.started[id] ?? 0, now);
    if (!found) continue;
    insides.set(id, found.line);
    if (found.refuses) continue;
    pressure.set(id, found);
    for (const each of found.path) pressed.set(each, (pressed.get(each) ?? 0) + found.line);
  }

  const inflow = new Map<string, number>();
  // How much of what arrives only reads. Trying again doesn't change that part.
  const kinds = new Map<string, { volume: number; reads: number }>();
  const addKind = (id: string, volume: number, reading: number) => {
    if (plan.sharing.size === 0) return;
    const { volume: all, reads } = kinds.get(id) ?? { volume: 0, reads: 0 };
    kinds.set(id, { volume: all + volume, reads: reads + volume * reading });
  };
  const asyncInflow = new Map<string, number>();
  const edgeFlow = new Map<string, number>();
  const retryFlow = new Map<string, number>();
  const released = new Map<string, RetryEntry[]>();
  // What is known about the requests that come in, and about those on each link.
  const mixes = new Map<string, Mix>();
  const sent = new Map<string, { volume: number; more: More }[]>();
  const addMix = (id: string, volume: number, more?: More) => {
    if (!plan.followed.has(id)) return;
    const mix = mixes.get(id) ?? new Mix();
    mix.add(volume, more);
    mixes.set(id, mix);
  };
  const waiting = new Map<string, RetryEntry[]>();
  const waitingNext: Record<string, WaitingCohort[]> = {};
  const tokensNext: Record<string, number> = {};
  const loopedNext: Record<string, number> = {};
  const behindNext: Record<string, number> = {};
  // What each queue has handed over that its reader has not started on. It is
  // never more than the reader does in a tick.
  const handed = new Map(Object.entries(state.handed));
  const passes = new Map<string, Pass>();
  const modes = new Map<string, BreakerState["mode"]>();

  // Retries due this tick come out of per-edge state, so they are known
  // before any node is processed. That keeps the pass acyclic. They pass
  // through the edge's breaker like any other attempt. A killed caller loses
  // the retries it was holding.
  const sendAgain = (edge: SimEdge, entries: RetryEntry[]) => {
    const volume = entries.reduce((sum, entry) => sum + entry.volume, 0);
    released.set(edge.id, [...(released.get(edge.id) ?? []), ...entries]);
    retryFlow.set(edge.id, (retryFlow.get(edge.id) ?? 0) + volume);
    inflow.set(
      edge.target,
      (inflow.get(edge.target) ?? 0) + volume * gateOf(edge),
    );
    for (const entry of entries) addMix(edge.target, entry.volume * gateOf(edge), entry.more);
  };
  for (const edge of plan.retried) {
    const due: RetryEntry[] = [];
    const rest: RetryEntry[] = [];
    for (const entry of isDown(edge.source) && !isPassing(edge.source) ? [] : (state.retries[edge.id] ?? [])) {
      if (entry.due <= nextTick) due.push(entry);
      else rest.push(entry);
    }
    waiting.set(edge.id, rest);
    const others = instead.get(edge.id);
    if (!others) sendAgain(edge, due);
    for (const other of others ?? []) {
      const part = portionOf(other);
      const [from, to] = [edge, other].map(({ target }) => plan.followed.get(target));
      sendAgain(
        other,
        due.map(({ more, ...entry }) => {
          const known = knownAt(more, from, to);
          return { ...entry, volume: entry.volume * part, ...(known && { more: known }) };
        }),
      );
    }
  }

  // Work that went round a loop last tick arrives now, before any node is
  // processed. Only async edges close loops, so no result travels back.
  for (const edge of plan.looped.size > 0 ? graph.edges : []) {
    const volume = state.looped[edge.id] ?? 0;
    if (volume <= 0) continue;
    edgeFlow.set(edge.id, volume);
    inflow.set(edge.target, (inflow.get(edge.target) ?? 0) + volume);
    asyncInflow.set(edge.target, (asyncInflow.get(edge.target) ?? 0) + volume);
    addKind(edge.target, volume, 0);
    addMix(edge.target, volume);
  }

  // What a rate limiter can let through next.
  const tokensOf = (node: SimNode, from: Record<string, number>) => {
    if (node.role === "source" || node.rateLimit <= 0) return Infinity;
    const bucket = rateBucketSize(node.rateLimit, node.rateBurst);
    return Math.min(
      bucket,
      Math.min(from[node.id] ?? bucket, bucket) + node.rateLimit * DT,
    );
  };

  // How much more to hand over. A reader takes only what it can start on now,
  // after its other traffic. Another queue takes what it can store.
  const roomFor = (edge: SimEdge) => {
    const target = nodes.get(edge.target);
    if (!target || isDown(target.id)) return 0;
    const past = passes.get(target.id);
    const held = past ? past.queue : (state.queues[target.id] ?? 0);
    const work = workOf(target);
    const space =
      target.role === "queue" ? Math.max(work, target.buffer) : work;
    const tokens = tokensOf(target, past ? tokensNext : state.tokens);
    const room =
      Math.min(space - held, tokens) - (inflow.get(target.id) ?? 0);
    // One copy reads each partition, so the rest get nothing from this queue.
    const most = target.role === "queue" ? Infinity : readersOf(nodes.get(edge.source));
    const own = most < copiesOf(target) ? Math.min(room, workOf(target, most)) : room;
    return Math.max(0, own - (handed.get(edge.id) ?? 0));
  };

  for (const id of order) {
    const node = nodes.get(id);
    if (!node) continue;

    const down = isDown(id);
    const passing = isPassing(id);
    const generated = node.role === "source" ? node.rps * factor * DT : 0;
    const direct = generated + (inflow.get(id) ?? 0);
    if (plan.sharing.size > 0) {
      const all = kinds.get(id);
      readingNow.set(id, all && all.volume > 0 ? all.reads / all.volume : readingOf(node));
    }
    const capacity = capacityOf(node);
    const budget = down ? 0 : workOf(node);
    const readers = plan.readers.get(id);
    const handover = readers
      ? planHandover(node, readers, budget, roomFor, state.behind)
      : null;

    // Messages from queues only come in where there is room left for them.
    let read = 0;
    if (!down && plan.reads.has(id)) {
      const ready = plan.reads.get(id)!.filter((edge) => !isDown(edge.source));
      const offered = ready.reduce(
        (sum, edge) => sum + (handed.get(edge.id) ?? 0),
        0,
      );
      const held = state.queues[id] ?? 0;
      const free =
        node.role !== "queue"
          ? budget - held
          : handover
            ? handover.space(held)
            : node.buffer + budget - held;
      const spare = Math.min(free, tokensOf(node, state.tokens)) - direct;
      read = Math.min(offered, Math.max(0, spare));
      for (const edge of ready) {
        const waitingHere = handed.get(edge.id) ?? 0;
        const taken = offered > 0 ? waitingHere * (read / offered) : 0;
        edgeFlow.set(edge.id, taken);
        addKind(id, taken, 0);
        addMix(id, taken);
        handed.set(edge.id, waitingHere - taken);
      }
      asyncInflow.set(id, (asyncInflow.get(id) ?? 0) + read);
    }
    const arrivals = direct + read;
    const limit = node.buffer > 0 ? timeoutTicks(node.timeoutMs) : 0;

    // A rate limiter is a token bucket in front of capacity: it admits up to
    // its refill plus whatever burst has built up, and turns the rest away at
    // once. Those requests use no capacity and never join the line. A killed
    // node refuses everything before it gets that far.
    let limited = 0;
    // Callers still send to a copy that is down. Queues only give to those that ask.
    const loss = lossNow.get(id);
    const missed =
      loss && !down ? direct * missedPart(loss, upOf(node) + loss.gone, node, readingOf(node)) : 0;
    const around = missed > 0 && plan.passing.has(id);
    const reaching = arrivals - missed;
    if (down) {
      if (state.tokens[id] !== undefined) tokensNext[id] = state.tokens[id];
    } else if (node.role !== "source" && node.rateLimit > 0) {
      const available = tokensOf(node, state.tokens);
      const allowed = Math.min(reaching, available);
      limited = reaching - allowed;
      tokensNext[id] = available - allowed;
    }
    const entering = down ? 0 : reaching - limited;
    const unavailable = passing || around ? 0 : down ? arrivals : missed;
    const past = passing ? arrivals : around ? missed : 0;

    const serve: Serve =
      handover?.serve ??
      ((kept, extra) => Math.min(kept + extra, budget));

    // A killed node accepts and serves nothing, so its line is frozen:
    // requests already waiting stay put, and still time out.
    const settled =
      limit > 0
        ? settleCohorts(node, state, nextTick, entering, serve, limit)
        : settleScalar(node, state, entering, serve);

    if (settled.cohorts && settled.cohorts.length > 0) {
      waitingNext[id] = settled.cohorts;
    }

    // A queue's callers only need the hand-off, so its timeouts are silent.
    const timeoutShare =
      node.role === "queue" || arrivals <= 0
        ? 0
        : Math.min(1, settled.expired / arrivals);

    const limits = plan.limited.has(id);
    const places = limits ? placesOf(node, copiesOf(node)) : Infinity;
    const holdS = limits ? holdOf(node) : 0;

    const ownPart = past > 0 ? settled.served / (settled.served + past) : 1;
    const answers = down ? 0 : ownPart * answering(node, state.filled[id] ?? 1);
    const asked = plan.followed.get(id);
    if (asked && generated > 0) addMix(id, generated);
    const groups = mixes.get(id)?.groups ?? ALL_NEW;
    // What the cache answers of one group of requests.
    const hitsIn = ({ more }: Group) => (asked && asked.own >= 0 ? holds(answers, more?.[asked.own]) : answers);

    passes.set(id, {
      generated,
      arrivals,
      read,
      admitted: entering - settled.overflow + past,
      served: settled.served + past,
      dropped: unavailable + limited + settled.overflow + settled.evicted,
      limited,
      unavailable,
      down,
      own: settled.served,
      hits: groups.reduce((sum, group) => sum + group.part * hitsIn(group), 0),
      answers,
      groups,
      failRate: down ? 0 : ownPart * node.failRate,
      timedOut: settled.expired,
      timeoutShare,
      queue: settled.queue,
      capacity,
      pace: holdS > 0 ? Math.min(capacity, places / holdS) : capacity,
      holdS,
      places,
      // What a killed component was working on is gone.
      held: limits && !down ? heldAfter(heldNow[id] ?? 0, settled.served, holdS, DT) : 0,
      admission: down
        ? Number(passing)
        : arrivals > 0
          ? (entering - settled.overflow + past) / arrivals
          : 1,
      utilization: entering / DT / capacity,
      load: entering / DT,
      maxWait: limit > 0 ? limit * DT : Infinity,
      pressed: pressed.get(id) ?? Infinity,
    });

    if (handover) {
      for (const { edge, volume } of handover.given(settled.served)) {
        handed.set(edge.id, (handed.get(edge.id) ?? 0) + volume);
      }
      for (const { edge, messages } of handover.behind()) {
        behindNext[edge.id] = messages;
      }
      continue;
    }

    const edges = outgoing.get(id) ?? [];
    const { served } = passes.get(id)!;
    const goingOn = groups.map((group) => 1 - hitsIn(group));

    for (const edge of edges) {
      const need = asked?.needs.get(edge.id);
      const below = asked?.below.get(edge.id);
      const parts: { volume: number; more: More }[] = [];
      let flow = 0;
      for (let k = 0; k < groups.length; k++) {
        const { part, more } = groups[k];
        const needed = need === undefined ? portionOf(edge) : holds(edge.share, more?.[need]);
        const volume = served * part * goingOn[k] * needed;
        flow += volume;
        parts.push({ volume, more: more && below?.map((here) => more[here]) });
      }
      if (plan.looped.has(edge.id)) {
        if (flow > 0) loopedNext[edge.id] = Math.min(flow, MAX_LOOP_VOLUME);
        continue;
      }
      const reaching = flow * gateOf(edge);
      if (plan.sharing.size > 0) {
        addKind(edge.target, reaching, isAsync(edge) ? 0 : readingAfter(readingOf(node), answers));
      }
      sent.set(edge.id, parts);
      for (const { volume, more } of parts) addMix(edge.target, volume * gateOf(edge), more);
      edgeFlow.set(edge.id, (edgeFlow.get(edge.id) ?? 0) + flow);
      inflow.set(edge.target, (inflow.get(edge.target) ?? 0) + reaching);
      if (isAsync(edge)) {
        asyncInflow.set(
          edge.target,
          (asyncInflow.get(edge.target) ?? 0) + reaching,
        );
      }
    }
  }

  const queues: Record<string, number> = {};
  const heldNext: Record<string, number> = {};
  const fleetsNext: Record<string, Fleet> = {};
  for (const [id, now] of passes) {
    queues[id] = now.queue;
    if (plan.limited.has(id)) heldNext[id] = now.held;
    const fleet = fleets.get(id);
    if (!fleet) continue;
    const node = nodes.get(id)!;
    // Copies without a partition count as idle.
    const busy = Math.min(1, now.served / (now.capacity * DT));
    // Nothing measures a component that is down.
    fleetsNext[id] = now.down
      ? fleet
      : review(node, fleet, nextTick, busy * Math.min(1, node.useful / fleet.ready), Math.round(1 / DT));
  }
  const arrived: Record<string, number> = {};
  const started: Record<string, number> = {};
  for (const id of plan.counted) {
    const pass = passes.get(id);
    if (!pass) continue;
    arrived[id] = pass.arrivals / DT;
    if (plan.waits.has(id)) started[id] = pass.own / DT;
  }
  const measures =
    nextTick % MEASURE_TICKS === 0 && (plan.limited.size > 0 || plan.timed.length > 0);
  const usual = usualOf(plan, passes);
  const { ok, fetched, kinds: endsOf } = successes(plan, passes, usual, gateOf, portionOf, state.calls, state.allowed);
  const filled: Record<string, number> = {};
  for (const id of new Set([...Object.keys(state.filled), ...faults, ...emptier.keys()])) {
    const node = nodes.get(id);
    const pass = passes.get(id);
    if (!node || !pass) continue;
    const full = pass.down
      ? emptied(node)
      : fill(node, state.filled[id] ?? 1, pass.own, fetched.get(id) ?? 1) *
        (emptied(node) === 0 ? 1 - (emptier.get(id) ?? 0) : 1);
    if (full < 1) filled[id] = full;
  }
  const readingNext: Record<string, number> = {};
  for (const id of plan.sharing) readingNext[id] = readingOf(nodes.get(id)!);
  const successOf = (id: string) => ok.get(id) ?? 1;
  // The requests on a link by kind, how often each gets a good answer, and how
  // often that comes in time.
  const kindsOver = (edge: SimEdge, groups: Group[]) => {
    const at = plan.followed.get(edge.target);
    const ends = endsOf.get(edge.target);
    const often = usual.get(edge.target);
    if (!at || !ends || !often) return null;
    const { good = 1, kinds: times } = state.calls[edge.id] ?? {};
    return { at, often, parts: partsIn(at, often, groups), ends, works: ends.map((end, k) => end * (times?.[k]?.good ?? good)) };
  };
  // All attempts on a link together, new ones and those made again.
  const sentOf = (edge: SimEdge): Group[] => {
    if (!plan.followed.has(edge.target)) return ALL_NEW;
    const mix = new Mix();
    for (const { volume, more } of [...(sent.get(edge.id) ?? []), ...(released.get(edge.id) ?? [])]) mix.add(volume, more);
    return mix.groups;
  };
  const times = timed || measures ? endings(plan, passes, usual, sentOf, gateOf, portionOf, state.calls, state.allowed) : null;
  const over = new Map<string, { answered: number; worked: number }>();
  const attemptsOver = (edge: SimEdge) => {
    const known = over.get(edge.id);
    if (known) return known;
    const found = plan.async.has(edge.id) ? null : kindsOver(edge, sentOf(edge));
    const all = (of: number[]) => found!.parts.reduce((sum, part, k) => sum + part * of[k], 0);
    const answered = found ? all(found.ends) : successOf(edge.target);
    const worked = found ? all(found.works) : answered * (state.calls[edge.id]?.good ?? 1);
    over.set(edge.id, { answered, worked });
    return { answered, worked };
  };
  // How often one attempt over a link works, for whoever made it.
  const workedOf = (edge: SimEdge) => attemptsOver(edge).worked;

  let { holds: holdsNext, bare: bareNext, calls: callsNext } = state;
  if (measures && times) {
    const { outcomes, kinds: ways, tries, holds, bares } = times;
    bareNext = Object.fromEntries(bares);
    holdsNext = {};
    callsNext = {};
    for (const id of plan.limited) holdsNext[id] = holds.get(id) ?? 0;
    for (const edge of plan.timed) {
      const ms = edge.timeoutMs > 0 ? edge.timeoutMs : Infinity;
      const inTime = ({ good, bad }: Outcome) => ({ good: within(good, ms).share, bad: within(bad, ms).share });
      const each = ways.get(edge.target);
      callsNext[edge.id] = {
        ...inTime(outcomes.get(edge.target) ?? DONE),
        failMs: tries.get(edge.id)?.bad.mean ?? 0,
        ...(each && { kinds: each.map(inTime) }),
      };
    }
  }

  // A job that failed goes back in its queue, to be tried again.
  const returned = new Map<string, number>();
  for (const [id, readers] of plan.readers) {
    const node = nodes.get(id)!;
    const now = queues[id] ?? 0;
    let most = now;
    for (const edge of readers) {
      const failed = (edgeFlow.get(edge.id) ?? 0) * (1 - successOf(edge.target));
      if (!(failed > 0)) continue;
      const messages = messagesIn(failed, edge, node);
      if (node.fanout === "split") {
        most += messages;
      } else {
        behindNext[edge.id] = (behindNext[edge.id] ?? 0) + messages;
        most = Math.max(most, behindNext[edge.id]);
      }
    }
    if (most <= now) continue;
    returned.set(id, most - now);
    queues[id] = most;
    waitingNext[id]?.push({ tick: nextTick, volume: most - now });
  }
  const extra: Record<string, number> = {};
  for (const id of plan.readers.keys()) {
    const over = (queues[id] ?? 0) - nodes.get(id)!.buffer;
    if (over > 0) extra[id] = over;
  }

  const retries: Record<string, RetryEntry[]> = {};
  const spare: Record<string, number> = {};
  const allowed: Record<string, number> = {};
  const breakersNext: Record<string, BreakerState> = {};
  // Attempts the breaker blocked fail too, so they are retried like any
  // other failure.
  const failsOver = (edge: SimEdge) => {
    const found = kindsOver(edge, ALL_NEW);
    const open = gateOf(edge);
    if (!found) {
      const fail = 1 - open * workedOf(edge);
      return () => ({ fail, left: undefined });
    }
    const { at, often, works } = found;
    const fails = works.map((work) => 1 - open * work);
    if (fails.every((fail) => fail <= 0)) return () => ({ fail: 0, left: undefined });
    return (more: More) => {
      const parts = more ? partsOf(at, often, more) : found.parts;
      return { fail: parts.reduce((sum, part, k) => sum + part * fails[k], 0), left: failedOf(at, often, more, parts, fails) };
    };
  };
  for (const edge of plan.breakable) {
    const breaker = breakerNow.get(edge.id)!;
    const sent = (edgeFlow.get(edge.id) ?? 0) + (retryFlow.get(edge.id) ?? 0);
    modes.set(edge.id, breaker.mode);
    observeBreaker(breaker, edge, sent * gateOf(edge), 1 - workedOf(edge), nextTick);
    breakersNext[edge.id] = breaker;
  }
  // Attempts that failed this tick come back once the caller knows and has
  // waited its backoff, until the edge's retries are used up.
  for (const edge of plan.retried) {
    const pending = waiting.get(edge.id)!;
    const known = nextTick + Math.round((state.calls[edge.id]?.failMs ?? 0) / (DT * 1000));
    const failing = failsOver(edge);
    const again: { attempt: number; volume: number; left: More }[] = [];
    const add = (attempt: number, volume: number, more: More) => {
      if (!(volume > MIN_RETRY_VOLUME)) return;
      const { fail, left } = failing(more);
      again.push({ attempt, volume: volume * fail, left });
    };
    for (const { volume, more } of sent.get(edge.id) ?? []) add(1, volume, more);
    for (const { attempt, volume, more } of released.get(edge.id) ?? []) {
      if (attempt < edge.retries) add(attempt + 1, volume, more);
    }
    let part = 1;
    if (edge.retryLimit > 0) {
      const wanted = again.reduce((sum, { volume }) => sum + volume, 0);
      const fresh = (sent.get(edge.id) ?? []).reduce((sum, { volume }) => sum + volume, 0);
      const most = (state.spare[edge.id] ?? 0) * KEPT + fresh * edge.retryLimit;
      if (wanted > most) part = most / wanted;
      spare[edge.id] = most - wanted * part;
      allowed[edge.id] = part;
    }
    for (const { attempt, volume, left } of again) {
      schedule(pending, known + retryDelayTicks(edge.backoffMs, attempt), attempt, volume * part, left);
    }
    if (pending.length > 0) retries[edge.id] = pending;
  }

  const next: SimState = {
    tick: nextTick,
    queues,
    retries,
    spare,
    allowed,
    waiting: waitingNext,
    breakers: breakersNext,
    tokens: tokensNext,
    looped: loopedNext,
    handed: Object.fromEntries([...handed].filter(([, volume]) => volume > 0)),
    behind: behindNext,
    extra,
    fleets: fleetsNext,
    filled,
    losses: Object.fromEntries(lossNow),
    reading: readingNext,
    checks: checksNext,
    held: heldNext,
    holds: holdsNext,
    bare: bareNext,
    arrived,
    started,
    calls: callsNext,
  };
  const frame = frameOf(graph, plan, {
    tick: nextTick,
    passes,
    times,
    successOf,
    attemptsOver,
    fleets,
    lossNow,
    reading: readingNext,
    returned,
    asyncInflow,
    edgeFlow,
    retryFlow,
    modes,
    gateOf,
    moved,
  });
  return { state: next, frame };
}

// What a tick did, for the screen and the summary.
function frameOf(
  graph: SimGraph,
  plan: Plan,
  {
    tick,
    passes,
    times,
    successOf,
    attemptsOver,
    fleets,
    lossNow,
    reading,
    returned,
    asyncInflow,
    edgeFlow,
    retryFlow,
    modes,
    gateOf,
    moved,
  }: {
    tick: number;
    passes: Map<string, Pass>;
    // Left out where nobody looks at them.
    times: { outcomes: Map<string, Outcome>; owns: Map<string, number> } | null;
    successOf: (id: string) => number;
    attemptsOver: (edge: SimEdge) => { answered: number; worked: number };
    fleets: Map<string, Fleet>;
    lossNow: Map<string, Loss>;
    reading: Record<string, number>;
    returned: Map<string, number>;
    asyncInflow: Map<string, number>;
    edgeFlow: Map<string, number>;
    retryFlow: Map<string, number>;
    modes: Map<string, BreakerState["mode"]>;
    gateOf: (edge: SimEdge) => number;
    moved: Map<string, number>;
  },
): Frame {
  const { order, nodes } = plan;
  const nodeFrames: Record<string, NodeFrame> = {};
  const edgeFrames: Record<string, EdgeFrame> = {};
  let generated = 0;
  let goodput = 0;
  let dropped = 0;
  let lost = 0;
  let retrying = 0;
  let timedOut = 0;
  let shortCircuited = 0;
  let throttled = 0;

  for (const id of order) {
    const node = nodes.get(id);
    const pass = passes.get(id);
    if (!node || !pass) continue;

    const { good } = times?.outcomes.get(id) ?? DONE;
    nodeFrames[id] = {
      offered: pass.arrivals / DT,
      admitted: pass.admitted / DT,
      served: pass.served / DT,
      dropped: pass.dropped / DT,
      limited: pass.limited / DT,
      unavailable: pass.unavailable / DT,
      timedOut: pass.timedOut / DT,
      down: pass.down,
      queue: pass.queue,
      utilization: Math.min(1, Math.max(pass.utilization, pass.held / pass.places)),
      success: successOf(id),
      latencyMs: good.mean,
      latencyVariance: good.variance,
      ownLatencyMs: times?.owns.get(id) ?? 0,
    };
    if (good.groups) nodeFrames[id].latencyGroups = good.groups;
    if (plan.limited.has(id)) {
      nodeFrames[id].held = pass.held;
      nodeFrames[id].places = pass.places;
    }
    if (pass.answers < node.hitRatio) nodeFrames[id].hits = pass.answers;
    const fleet = fleets.get(id);
    if (fleet) Object.assign(nodeFrames[id], copiesIn(fleet));
    const gone = pass.down ? 0 : (lossNow.get(id)?.gone ?? 0);
    if (gone > 0) nodeFrames[id].lost = gone;
    if (gone > 0 && !fleet) nodeFrames[id].copies = node.instances - gone;
    if (reading[id] !== undefined) nodeFrames[id].reading = reading[id];
    const whole = node.capacity * (nodeFrames[id].copies ?? node.instances);
    if (pass.capacity !== whole) nodeFrames[id].limit = pass.capacity;
    const back = returned.get(id);
    if (back) nodeFrames[id].returned = back / DT;

    generated += pass.generated / DT;
    goodput += (pass.generated / DT) * successOf(id);
    throttled += pass.limited / DT;

    const viaAsync =
      pass.arrivals > 0
        ? Math.min(1, (asyncInflow.get(id) ?? 0) / pass.arrivals)
        : 0;
    // A queue tries its failed jobs again, so those are not lost.
    const viaQueue = pass.arrivals > 0 ? pass.read / pass.arrivals : 0;
    lost += (pass.dropped / DT) * Math.max(0, viaAsync - viaQueue);
    dropped += (pass.dropped / DT) * (1 - viaAsync);

    const expired = pass.timedOut / DT;
    timedOut += expired;
    if (node.role === "queue") {
      lost += expired;
    } else {
      const again = Math.min(expired, pass.arrivals / DT) * viaQueue;
      lost += Math.max(0, expired * viaAsync - again);
      dropped += expired * (1 - viaAsync);
    }
  }

  for (const edge of graph.edges) {
    const original = edgeFlow.get(edge.id) ?? 0;
    const retry = retryFlow.get(edge.id) ?? 0;
    const open = gateOf(edge);
    const attempts = (original + retry) * open;
    const flow = attempts / DT;
    const blocked = ((original + retry) * (1 - open)) / DT;
    const pass = passes.get(edge.target);
    const accepted = pass
      ? pass.admission * (1 - pass.failRate) * (1 - pass.timeoutShare)
      : 1;
    const { answered, worked } = attemptsOver(edge);
    const targetFail = 1 - worked;
    const late = flow * (answered - worked);
    const again = plan.async.has(edge.id) && plan.readers.has(edge.source);
    // It got in and failed after that, there or further on, and nobody is told.
    if (pass && plan.async.has(edge.id) && !again && nodes.get(edge.target)?.role !== "queue") {
      lost += flow * Math.max(0, pass.admission * (1 - pass.timeoutShare) - successOf(edge.target));
    }

    edgeFrames[edge.id] = {
      flow,
      retry: again ? flow * targetFail : (retry * open) / DT,
      blocked,
      breaker: modes.get(edge.id) ?? "off",
      failed: flow * targetFail,
      // Nothing is refused for good when it is tried again.
      rejected: again ? 0 : flow * (1 - accepted),
    };
    if (late > 0) edgeFrames[edge.id].late = late;
    const part = moved.get(edge.id);
    if (part !== undefined) edgeFrames[edge.id].part = part;
    retrying += edgeFrames[edge.id].retry;
    shortCircuited += blocked;
  }

  return {
    t: tick * DT,
    nodes: nodeFrames,
    edges: edgeFrames,
    totals: {
      generated,
      goodput,
      dropped,
      lost,
      retries: retrying,
      timedOut,
      shortCircuited,
      throttled,
    },
  };
}
