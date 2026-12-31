import {
  ZERO,
  constant,
  exponential,
  sum,
  waitForWorker,
  within,
  type Moments,
} from "./latency-estimate";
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
  // The part it answers itself, and the part it fails by itself, right now.
  hits: number;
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
) {
  if (!(volume > MIN_RETRY_VOLUME)) return;
  const existing = list.find(
    (entry) => entry.due === due && entry.attempt === attempt,
  );
  if (existing) existing.volume += volume;
  else list.push({ due, attempt, volume });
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
  // Where it changes what comes next whether requests end well.
  judged: Set<string>;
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
    judged: new Set(),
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

  for (const { target } of [...plan.retried, ...plan.breakable]) plan.judged.add(target);
  for (const id of plan.reads.keys()) plan.judged.add(id);
  // How a request ends depends on everything it waits for.
  for (const id of plan.judged) {
    for (const edge of outgoing.get(id) ?? []) {
      if (!plan.async.has(edge.id)) plan.judged.add(edge.target);
    }
  }

  plans.set(graph, plan);
  return plan;
}

// How often a request to each node ends well, worked out from the last node back.
// This decides what happens next, so every tick needs it. Times come after.
function successes(
  plan: Plan,
  passes: Map<string, Pass>,
  gateOf: (edge: SimEdge) => number,
  portionOf: (edge: SimEdge) => number,
  callTimes: Record<string, CallTimes>,
  all: boolean,
) {
  const { order, nodes, outgoing } = plan;
  const ok = new Map<string, number>();
  // The same for everything it calls.
  const fetched = new Map<string, number>();
  const callOver = (edge: SimEdge) => {
    if (plan.async.has(edge.id)) return 1;
    const inTime = callTimes[edge.id]?.good ?? 1;
    const fails = 1 - gateOf(edge) * (ok.get(edge.target) ?? 1) * inTime;
    return edge.retries > 0 ? 1 - fails ** (edge.retries + 1) : 1 - fails;
  };
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    if (!all && !plan.judged.has(id)) continue;
    const node = nodes.get(id);
    const pass = passes.get(id);
    if (!node || !pass) continue;
    const weight = plan.weights.get(id) ?? 0;
    const splits = node.fanout === "split" && weight > 0;
    let calls = splits ? 0 : 1;
    for (const edge of outgoing.get(id) ?? []) {
      if (splits) calls += portionOf(edge) * callOver(edge);
      else if (node.fanout === "all") calls *= 1 - edge.share * (1 - callOver(edge));
    }
    fetched.set(id, Math.min(1, Math.max(0, calls)));
    const handled = pass.hits + (1 - pass.hits) * calls;
    const share = pass.admission * (1 - pass.timeoutShare) * (1 - pass.failRate) * handled;
    ok.set(id, Math.min(1, Math.max(0, share)));
  }
  return { ok, fetched };
}

// How a request to each node ends and how long that takes, and the mean delay
// each node adds by itself.
function endings(
  plan: Plan,
  passes: Map<string, Pass>,
  gateOf: (edge: SimEdge) => number,
  portionOf: (edge: SimEdge) => number,
  callTimes: Record<string, CallTimes>,
) {
  const { order, nodes, outgoing } = plan;
  const outcomes = new Map<string, Outcome>();
  const owns = new Map<string, number>();
  // How one attempt over a link ends, and how long each request takes a place.
  const tries = new Map<string, Outcome>();
  const holds = new Map<string, number>();
  // The part of that spent waiting for a turn somewhere.
  const idle = new Map<string, number>();
  const bares = new Map<string, number>();

  // One call over an edge, with its retries. An open breaker fails it at once.
  // The waits are the whole-tick delays the engine really schedules.
  const callOver = (edge: SimEdge): Outcome => {
    if (plan.async.has(edge.id)) return DONE;
    const open = gateOf(edge);
    const target = givingUp(
      outcomes.get(edge.target) ?? DONE,
      edge.timeoutMs,
      callTimes[edge.id] ?? IN_TIME,
    );
    tries.set(edge.id, target);
    const attempt =
      open >= 1
        ? target
        : oneOf([
            { weight: open, outcome: target },
            { weight: 1 - open, outcome: REFUSED },
          ]);
    return withRetries(attempt, plan.retryDelaysMs.get(edge.id) ?? []);
  };

  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    const node = nodes.get(id);
    const pass = passes.get(id);
    if (!node || !pass) continue;

    const edges = outgoing.get(id) ?? [];
    const weight = plan.weights.get(id) ?? 0;
    let calls = DONE;
    if (node.fanout === "all") {
      calls = together(
        edges
          .filter((edge) => edge.share > 0 && !plan.async.has(edge.id))
          .map((edge) =>
            edge.share >= 1
              ? callOver(edge)
              : oneOf([
                  { weight: edge.share, outcome: callOver(edge) },
                  { weight: 1 - edge.share, outcome: DONE },
                ]),
          ),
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
    const handled = after(
      own,
      oneOf([
        { weight: pass.hits, outcome: DONE },
        { weight: 1 - pass.hits, outcome: calls },
      ]),
    );
    const gaveUpMs = pass.timeoutShare > 0 ? pass.maxWait * 1000 : 0;
    const inTime = pass.admission * (1 - pass.timeoutShare);
    outcomes.set(
      id,
      oneOf([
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
      ]),
    );
  }
  return { outcomes, owns, tries, holds, bares };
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

export const step = (...tick: Tick): StepResult => {
  const { state, frame } = advance(tick, true);
  return { state, frame: frame! };
};

// The same step for a tick nobody looks at, without the frame.
export const skip = (...tick: Tick): SimState => advance(tick, false).state;

function advance(
  [graph, order, state, loadFactor, killed = NO_FAULTS, losses = NO_LOSSES]: Tick,
  seen: boolean,
): { state: SimState; frame: Frame | null } {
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
  };
  for (const edge of plan.retried) {
    const due: RetryEntry[] = [];
    const rest: RetryEntry[] = [];
    for (const entry of isDown(edge.source) && !isPassing(edge.source) ? [] : (state.retries[edge.id] ?? [])) {
      if (entry.due <= nextTick) due.push(entry);
      else rest.push({ ...entry });
    }
    waiting.set(edge.id, rest);
    const others = instead.get(edge.id);
    if (!others) sendAgain(edge, due);
    for (const other of others ?? []) {
      const part = portionOf(other);
      sendAgain(other, due.map((entry) => ({ ...entry, volume: entry.volume * part })));
    }
  }

  // Work that went round a loop last tick arrives now, before any node is
  // processed. Only async edges close loops, so no result travels back.
  for (const edge of graph.edges) {
    const volume = state.looped[edge.id] ?? 0;
    if (volume <= 0) continue;
    edgeFlow.set(edge.id, volume);
    inflow.set(edge.target, (inflow.get(edge.target) ?? 0) + volume);
    asyncInflow.set(edge.target, (asyncInflow.get(edge.target) ?? 0) + volume);
    addKind(edge.target, volume, 0);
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
      hits: down ? 0 : ownPart * answering(node, state.filled[id] ?? 1),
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
    const { served, hits } = passes.get(id)!;
    const emitted = served * (1 - hits);

    for (const edge of edges) {
      const flow = emitted * portionOf(edge);
      if (plan.looped.has(edge.id)) {
        if (flow > 0) loopedNext[edge.id] = Math.min(flow, MAX_LOOP_VOLUME);
        continue;
      }
      const reaching = flow * gateOf(edge);
      if (plan.sharing.size > 0) {
        addKind(edge.target, reaching, isAsync(edge) ? 0 : readingAfter(readingOf(node), hits));
      }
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
  const filling = Object.keys(state.filled).length > 0;
  const { ok, fetched } = successes(plan, passes, gateOf, portionOf, state.calls, seen || filling);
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
  const times = seen || measures ? endings(plan, passes, gateOf, portionOf, state.calls) : null;
  // How often one attempt over a link works, for whoever made it.
  const workedOf = (edge: SimEdge) =>
    successOf(edge.target) * (state.calls[edge.id]?.good ?? 1);

  let { holds: holdsNext, bare: bareNext, calls: callsNext } = state;
  if (measures && times) {
    const { outcomes, tries, holds, bares } = times;
    bareNext = Object.fromEntries(bares);
    holdsNext = {};
    callsNext = {};
    for (const id of plan.limited) holdsNext[id] = holds.get(id) ?? 0;
    for (const edge of plan.timed) {
      const { good, bad } = outcomes.get(edge.target) ?? DONE;
      const ms = edge.timeoutMs > 0 ? edge.timeoutMs : Infinity;
      callsNext[edge.id] = {
        good: within(good, ms).share,
        bad: within(bad, ms).share,
        failMs: tries.get(edge.id)?.bad.mean ?? 0,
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
  const breakersNext: Record<string, BreakerState> = {};
  // Attempts the breaker blocked fail too, so they are retried like any
  // other failure.
  const failShare = (edge: SimEdge) => 1 - gateOf(edge) * workedOf(edge);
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
    const fail = failShare(edge);
    const known = nextTick + Math.round((state.calls[edge.id]?.failMs ?? 0) / (DT * 1000));
    const again = (attempt: number, volume: number) =>
      schedule(pending, known + retryDelayTicks(edge.backoffMs, attempt), attempt, volume * fail);
    again(1, edgeFlow.get(edge.id) ?? 0);
    for (const { attempt, volume } of released.get(edge.id) ?? []) {
      if (attempt < edge.retries) again(attempt + 1, volume);
    }
    if (pending.length > 0) retries[edge.id] = pending;
  }

  const next: SimState = {
    tick: nextTick,
    queues,
    retries,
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
  if (!seen || !times) return { state: next, frame: null };

  const frame = frameOf(graph, plan, {
    tick: nextTick,
    passes,
    outcomes: times.outcomes,
    owns: times.owns,
    successOf,
    workedOf,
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
    outcomes,
    owns,
    successOf,
    workedOf,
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
    outcomes: Map<string, Outcome>;
    owns: Map<string, number>;
    successOf: (id: string) => number;
    workedOf: (edge: SimEdge) => number;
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

    const { good } = outcomes.get(id) ?? DONE;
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
      ownLatencyMs: owns.get(id) ?? 0,
    };
    if (good.groups) nodeFrames[id].latencyGroups = good.groups;
    if (plan.limited.has(id)) {
      nodeFrames[id].held = pass.held;
      nodeFrames[id].places = pass.places;
    }
    if (pass.hits < node.hitRatio) nodeFrames[id].hits = pass.hits;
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
    const targetFail = 1 - workedOf(edge);
    const late = flow * (successOf(edge.target) - workedOf(edge));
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
