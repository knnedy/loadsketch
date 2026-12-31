import { isAsyncEdge } from "../graph";
import { readingIn, sharesReads } from "../copies";
import { watchedIn } from "../health";
import type { Outage } from "../run-settings";
import type { SimEdge, SimGraph, SimNode } from "../types";

// Follows every request on its own, for tests of the average-flow engine. No
// breakers, rate limits or queues that wait for their readers.

export interface ReferenceResult {
  generated: number;
  succeeded: number;
  successRate: number;
  p50: number;
  p95: number;
  p99: number;
  // How many got their answer in each second.
  answered: number[];
  events: number;
}

interface Station {
  node: SimNode;
  // Workers needed for the node to reach its capacity at its latency.
  workers: number;
  serviceS: number;
  busy: number;
  // The most it has in hand, and how many it has now, with those that wait for
  // something they called.
  places: number;
  held: number;
  waiting: { start: () => void; expired: boolean }[];
  // How many copies there are, how many are down, and how many callers leave out.
  copies: number;
  gone: number;
  left: number;
  // The copies of a database one by one, because each does every write.
  each: Station[];
}

type Done = (ok: boolean) => void;

// What a request asks for stays the same when it is tried again: whether a cache
// has it, and which calls it needs. A load balancer only picks another server.
interface Asked {
  cached: Map<string, { known: boolean; item: number }>;
  needs: Map<string, boolean>;
  below: Map<string, Asked>;
}

const asks = (): Asked => ({ cached: new Map(), needs: new Map(), below: new Map() });

function remembered<T>(known: Map<string, T>, id: string, find: () => T): T {
  if (!known.has(id)) known.set(id, find());
  return known.get(id)!;
}

// How much the last request counts for how many of them only read.
const RECENT = 0.01;
const DRAIN_S = 60;

// A small seeded generator, so a run is repeatable.
function randomFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Agenda {
  private times: number[] = [];
  private actions: (() => void)[] = [];

  add(time: number, action: () => void) {
    const { times, actions } = this;
    let i = times.length;
    times.push(time);
    actions.push(action);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (times[parent] <= time) break;
      times[i] = times[parent];
      actions[i] = actions[parent];
      i = parent;
    }
    times[i] = time;
    actions[i] = action;
  }

  next(): { time: number; action: () => void } | null {
    const { times, actions } = this;
    if (times.length === 0) return null;
    const first = { time: times[0], action: actions[0] };
    const time = times.pop()!;
    const action = actions.pop()!;
    const size = times.length;
    if (size === 0) return first;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= size) break;
      if (child + 1 < size && times[child + 1] < times[child]) child++;
      if (times[child] >= time) break;
      times[i] = times[child];
      actions[i] = actions[child];
      i = child;
    }
    times[i] = time;
    actions[i] = action;
    return first;
  }
}

function station(node: SimNode): Station {
  const alone = { copies: node.instances, gone: 0, left: 0, each: [] };
  if (sharesReads(node)) {
    const one = { ...node, instances: 1 };
    const each = Array.from({ length: node.instances }, () => station(one));
    return { ...each[0], ...alone, node, each };
  }
  const capacity = node.capacity * node.instances;
  const latencyS = node.latencyMs / 1000;
  const places = node.atOnce > 0 && node.role !== "queue" ? node.atOnce * node.instances : Infinity;
  if (!Number.isFinite(capacity)) {
    return { node, workers: Infinity, serviceS: latencyS, busy: 0, places, held: 0, waiting: [], ...alone };
  }
  // A queue delivers one message at a time. Anything else runs as many
  // requests at once as its capacity and latency imply (Little's law).
  const workers =
    node.role === "queue" ? 1 : Math.max(1, Math.round(capacity * latencyS));
  return {
    node,
    workers,
    serviceS: workers / capacity,
    busy: 0,
    places,
    held: 0,
    waiting: [],
    ...alone,
  };
}

export function simulateRequests(
  graph: SimGraph,
  {
    seconds,
    warmupSeconds = 0,
    seed = 1,
    loadAt = () => 1,
    outages = [],
  }: {
    seconds: number;
    warmupSeconds?: number;
    seed?: number;
    loadAt?: (second: number) => number;
    outages?: Outage[];
  },
): ReferenceResult {
  const random = randomFrom(seed);
  const exponential = (mean: number) => -Math.log(1 - random()) * mean;
  const agenda = new Agenda();
  const readings = readingIn(graph);
  const stations = new Map(graph.nodes.map((n) => [n.id, station(n)]));
  const outgoing = new Map<string, SimEdge[]>();
  for (const edge of graph.edges) {
    outgoing.set(edge.source, [...(outgoing.get(edge.source) ?? []), edge]);
  }

  let now = 0;
  let generated = 0;
  let succeeded = 0;
  let open = 0;
  let events = 0;
  const answered = new Array<number>(seconds).fill(0);
  const latencies: number[] = [];
  const slowOf = (id: string) =>
    outages.find((outage) => outage.id === id && now >= outage.from && now < outage.until)?.slow ?? 1;
  const isDown = (id: string) =>
    outages.some((outage) => outage.id === id && !outage.copies && !outage.slow && now >= outage.from && now < outage.until);

  // Two checks in a row have to fail, and as many succeed as take that long. The
  // first comes at any moment, so it is noticed after one to two times between them.
  const unused = new Set<string>();
  for (const { node, edges } of watchedIn(graph)) {
    const every = node.noticeS / 1.5;
    const back = Math.max(1, Math.round(node.returnS / every + 0.5));
    for (const edge of edges) {
      let wrong = 0;
      const look = () => {
        const out = unused.has(edge.id);
        wrong = isDown(edge.target) === out ? 0 : wrong + 1;
        if (wrong >= (out ? back : 2)) {
          if (out) unused.delete(edge.id);
          else unused.add(edge.id);
          wrong = 0;
        }
        agenda.add(now + every, look);
      };
      agenda.add(random() * every, look);
    }
  }

  // Some copies of a component go down and come back, and callers find out by asking.
  // `emptied` is for a cache, whose items move to a copy that doesn't have them.
  const emptied = (id: string, part: number) => {
    const items = kept.get(id);
    for (let i = 0; items && i < items.length; i++) if (random() < part) items[i] = 0;
  };
  for (const { id, from, until, copies } of outages) {
    if (!copies) continue;
    const place = stations.get(id)!;
    const { node, workers, places } = place;
    const resize = () => {
      const part = 1 - Math.max(place.gone, place.left) / place.copies;
      place.workers = Math.round(workers * part);
      place.places = places * part;
      startNext(place);
    };
    const turn = (gone: number, seconds: number) => () => {
      place.gone = gone;
      resize();
      const every = seconds / 1.5;
      agenda.add(now + every * (1 + random()), () => {
        place.left = gone;
        emptied(id, copies / place.copies);
        resize();
      });
    };
    const lb = graph.edges
      .filter(({ target }) => target === id)
      .map(({ source }) => stations.get(source)!.node)
      .find(({ takesOver }) => takesOver);
    agenda.add(from, turn(copies, (lb ?? node).noticeS));
    agenda.add(until, turn(0, (lb ?? node).returnS));
  }

  // Which items a cache has, for those that go down. They are asked for equally often.
  const kept = new Map<string, Uint8Array>();
  for (const { id, from, copies, slow } of outages) {
    if (slow) continue;
    const node = stations.get(id)!.node;
    if (node.hitRatio === 0 || node.items === 0) continue;
    const items = new Uint8Array(node.items).fill(1);
    kept.set(id, items);
    if (!copies) agenda.add(from, () => items.fill(0));
  }

  // What each link with a limit on retries can still spend. It fades in ten seconds.
  const budgets = new Map<string, { left: number; at: number }>();
  const spareOf = (id: string) => {
    const { left, at } = budgets.get(id) ?? { left: 0, at: now };
    const budget = { left: left * Math.exp((at - now) / 10), at: now };
    budgets.set(id, budget);
    return budget;
  };

  // `reads` is whether a request only reads. That matters for databases with copies.
  const mixed = graph.nodes.some(sharesReads);
  function call(edge: SimEdge, attempt: number, reads: boolean, asked: Asked, done: Done) {
    if (attempt === 0 && edge.retryLimit > 0) spareOf(edge.id).left += edge.retryLimit;
    // Whoever gives up doesn't stop the work it asked for.
    let over = false;
    const end = (ok: boolean) => {
      if (over) return;
      over = true;
      if (ok || attempt >= edge.retries) return done(ok);
      if (edge.retryLimit > 0) {
        const spare = spareOf(edge.id);
        if (spare.left < 1) return done(ok);
        spare.left -= 1;
      }
      const wait = (edge.backoffMs * 2 ** attempt) / 1000;
      agenda.add(now + wait, () => call(edge, attempt + 1, reads, asked, done));
    };
    arrive(edge.target, reads, asked, end);
    if (edge.timeoutMs > 0) agenda.add(now + edge.timeoutMs / 1000, () => end(false));
  }

  // Calls run in parallel and the caller waits for all the synchronous ones.
  function callAll(node: SimNode, reads: boolean, asked: Asked, done: Done) {
    let edges = outgoing.get(node.id) ?? [];
    if (node.fanout === "split") {
      const used = edges.filter(({ id }) => !unused.has(id));
      if (used.length > 0) edges = used;
      const total = edges.reduce((sum, edge) => sum + edge.share, 0);
      let pick = random() * total;
      const chosen = edges.find((edge) => (pick -= edge.share) < 0);
      edges = chosen ? [chosen] : [];
    } else {
      edges = edges.filter((edge) => remembered(asked.needs, edge.target, () => random() < edge.share));
    }

    let open = 1;
    let allOk = true;
    const finish = (ok: boolean) => {
      allOk &&= ok;
      open -= 1;
      if (open === 0) done(allOk);
    };
    for (const edge of edges) {
      if (isAsyncEdge(edge, node)) {
        call({ ...edge, retries: 0, timeoutMs: 0 }, 0, false, asks(), () => {});
      } else {
        open += 1;
        const next = node.fanout === "split" ? asked : remembered(asked.below, edge.target, asks);
        call(edge, 0, reads, next, finish);
      }
    }
    finish(true);
  }

  // Starts what waits as long as there is a worker and a place for it.
  function startNext(place: Station) {
    while (place.waiting.length > 0 && place.busy < place.workers && place.held < place.places) {
      const next = place.waiting.shift()!;
      if (!next.expired) next.start();
    }
  }

  function arrive(id: string, reads: boolean, asked: Asked, done: Done) {
    const whole = stations.get(id)!;
    const { node } = whole;
    const { copies, gone, left, each } = whole;
    const goesOn = outgoing.get(id)?.some((edge) => !isAsyncEdge(edge, node));
    const onlyReads = each.length > 0 ? reads : true;
    if (gone > left && onlyReads && random() < (gone - left) / (copies - left)) {
      return node.passesOn && goesOn ? callAll(node, reads, asked, done) : done(false);
    }
    if (each.length === 0) return void enter(whole, id, reads, asked, done);
    // The first copy does the writing, and the others repeat it.
    const up = each.slice(0, copies - Math.max(gone, left));
    // They keep so many waiting in all, and a write waits at every one of them.
    const reading = readings.get(id)! * (1 - RECENT) + (reads ? RECENT : 0);
    readings.set(id, reading);
    const line = Math.round(node.buffer * (reading / up.length + 1 - reading));
    const load = ({ busy, waiting }: Station) => busy + waiting.length;
    if (reads) return void enter(up.reduce((a, b) => (load(b) < load(a) ? b : a)), id, reads, asked, done, line);
    if (enter(up[0], id, reads, asked, done, line)) up.slice(1).forEach(repeat);
  }

  function repeat(place: Station) {
    const start = () => {
      place.busy += 1;
      agenda.add(now + exponential(place.serviceS * slowOf(place.node.id)), () => {
        place.busy -= 1;
        startNext(place);
      });
    };
    if (place.busy < place.workers) start();
    else place.waiting.push({ start, expired: false });
  }

  // Says whether there was room for it.
  function enter(
    place: Station,
    id: string,
    reads: boolean,
    asked: Asked,
    done: Done,
    most = place.node.buffer,
  ): boolean {
    const { node } = place;
    const queue = node.role === "queue";
    if (isDown(id)) {
      const goesOn = outgoing.get(id)?.some((edge) => !isAsyncEdge(edge, node));
      if (node.passesOn && goesOn) callAll(node, reads, asked, done);
      else done(false);
      return false;
    }

    const start = () => {
      place.busy += 1;
      place.held += 1;
      agenda.add(now + exponential(place.serviceS * slowOf(id)), () => {
        place.busy -= 1;
        startNext(place);
        const failed = random() < node.failRate;
        const reply = (ok: boolean) => {
          place.held -= 1;
          startNext(place);
          if (!queue) done(ok && !failed);
        };
        const items = kept.get(id);
        const { known, item } = remembered(asked.cached, id, () => ({
          item: items ? Math.floor(random() * items.length) : 0,
          known: random() < (mixed ? (reads ? node.hitRatio / node.reading : 0) : node.hitRatio),
        }));
        if (known && (!items || items[item])) return reply(true);
        callAll(node, reads, asked, (ok) => {
          if (known && ok && items && !isDown(id)) items[item] = 1;
          reply(ok);
        });
      });
    };

    if (place.busy < place.workers && place.held < place.places) {
      start();
    } else {
      const line = place.waiting.filter((entry) => !entry.expired).length;
      if (line >= most) {
        done(false);
        return false;
      }
      const entry = { start, expired: false };
      place.waiting.push(entry);
      if (node.timeoutMs > 0) {
        agenda.add(now + node.timeoutMs / 1000, () => {
          if (!place.waiting.includes(entry)) return;
          entry.expired = true;
          if (!queue) done(false);
        });
      }
    }
    // A producer only waits for the hand-off.
    if (queue) done(true);
    return true;
  }

  for (const node of graph.nodes) {
    if (node.role !== "source") continue;
    const next = () => {
      if (now >= seconds) return;
      const rate = node.rps * loadAt(now);
      if (rate <= 0) return agenda.add(now + 0.1, next);
      const born = now;
      const counted = born >= warmupSeconds;
      if (counted) {
        generated += 1;
        open += 1;
      }
      callAll(node, mixed && random() < node.reading, asks(), (ok) => {
        if (!counted) return;
        open -= 1;
        if (!ok) return;
        succeeded += 1;
        if (now < seconds) answered[Math.floor(now)] += 1;
        latencies.push((now - born) * 1000);
      });
      agenda.add(now + exponential(1 / rate), next);
    };
    agenda.add(exponential(1 / Math.max(node.rps, 1e-9)), next);
  }

  // The same rules as Kubernetes, on requests that are really being handled.
  for (const place of stations.values()) {
    const { node } = place;
    if (node.maxInstances === 0) continue;
    const each = place.workers / node.instances;
    let copies = node.instances;
    let started = node.instances;
    let sum = 0;
    let samples = 0;
    const sample = () => {
      sum += Math.min(1, place.busy / place.workers);
      samples += 1;
      agenda.add(now + 0.1, sample);
    };
    const check = () => {
      const busy = sum / samples;
      sum = samples = 0;
      const needed = Math.min(node.maxInstances, Math.ceil((copies * busy) / node.targetBusy));
      if (busy > node.targetBusy * 1.1 && needed > started) {
        const added = Math.min(needed - started, Math.max(started, 4));
        started += added;
        agenda.add(now + node.startupS, () => {
          copies += added;
          place.workers = copies * each;
          if (node.atOnce > 0) place.places = copies * node.atOnce;
          startNext(place);
        });
      }
      agenda.add(now + 15, check);
    };
    agenda.add(0.1, sample);
    agenda.add(15, check);
  }

  for (let event = agenda.next(); event; event = agenda.next()) {
    // Whatever is still on its way gets its answer, or the longest ones would be missing.
    if (event.time > seconds && (open === 0 || event.time > seconds + DRAIN_S)) break;
    now = event.time;
    events += 1;
    event.action();
  }

  latencies.sort((a, b) => a - b);
  const at = (p: number) =>
    latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * p))] ??
    0;
  return {
    generated,
    succeeded,
    successRate: generated > 0 ? succeeded / generated : 1,
    p50: at(0.5),
    p95: at(0.95),
    p99: at(0.99),
    answered,
    events,
  };
}
