import { isAsyncEdge } from "../graph";
import type { SimEdge, SimGraph, SimNode } from "../types";

// Follows every request on its own, for tests of the average-flow engine. No
// breakers, rate limits, killed nodes or queues that wait for their readers.

export interface ReferenceResult {
  generated: number;
  succeeded: number;
  successRate: number;
  p50: number;
  p95: number;
  p99: number;
  events: number;
}

interface Station {
  node: SimNode;
  // Workers needed for the node to reach its capacity at its latency.
  workers: number;
  serviceS: number;
  busy: number;
  waiting: { start: () => void; expired: boolean }[];
}

type Done = (ok: boolean) => void;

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
  const capacity = node.capacity * node.instances;
  const latencyS = node.latencyMs / 1000;
  if (!Number.isFinite(capacity)) {
    return { node, workers: Infinity, serviceS: latencyS, busy: 0, waiting: [] };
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
    waiting: [],
  };
}

export function simulateRequests(
  graph: SimGraph,
  {
    seconds,
    warmupSeconds = 0,
    seed = 1,
    loadAt = () => 1,
  }: {
    seconds: number;
    warmupSeconds?: number;
    seed?: number;
    loadAt?: (second: number) => number;
  },
): ReferenceResult {
  const random = randomFrom(seed);
  const exponential = (mean: number) => -Math.log(1 - random()) * mean;
  const agenda = new Agenda();
  const stations = new Map(graph.nodes.map((n) => [n.id, station(n)]));
  const outgoing = new Map<string, SimEdge[]>();
  for (const edge of graph.edges) {
    outgoing.set(edge.source, [...(outgoing.get(edge.source) ?? []), edge]);
  }

  let now = 0;
  let generated = 0;
  let succeeded = 0;
  let events = 0;
  const latencies: number[] = [];

  function call(edge: SimEdge, attempt: number, done: Done) {
    arrive(edge.target, (ok) => {
      if (ok || attempt >= edge.retries) return done(ok);
      const wait = (edge.backoffMs * 2 ** attempt) / 1000;
      agenda.add(now + wait, () => call(edge, attempt + 1, done));
    });
  }

  // Calls run in parallel and the caller waits for all the synchronous ones.
  function callAll(node: SimNode, done: Done) {
    let edges = outgoing.get(node.id) ?? [];
    if (node.fanout === "split") {
      const total = edges.reduce((sum, edge) => sum + edge.share, 0);
      let pick = random() * total;
      const chosen = edges.find((edge) => (pick -= edge.share) < 0);
      edges = chosen ? [chosen] : [];
    } else {
      edges = edges.filter((edge) => random() < edge.share);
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
        call({ ...edge, retries: 0 }, 0, () => {});
      } else {
        open += 1;
        call(edge, 0, finish);
      }
    }
    finish(true);
  }

  function arrive(id: string, done: Done) {
    const place = stations.get(id)!;
    const { node } = place;
    const queue = node.role === "queue";

    const start = () => {
      place.busy += 1;
      agenda.add(now + exponential(place.serviceS), () => {
        place.busy -= 1;
        let next = place.waiting.shift();
        while (next?.expired) next = place.waiting.shift();
        next?.start();
        const failed = random() < node.failRate;
        const reply = queue ? () => {} : (ok: boolean) => done(ok && !failed);
        if (random() < node.hitRatio) reply(true);
        else callAll(node, reply);
      });
    };

    if (place.busy < place.workers) {
      start();
    } else {
      const line = place.waiting.filter((entry) => !entry.expired).length;
      if (line >= node.buffer) return done(false);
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
  }

  for (const node of graph.nodes) {
    if (node.role !== "source") continue;
    const next = () => {
      const rate = node.rps * loadAt(now);
      if (rate <= 0) return agenda.add(now + 0.1, next);
      const born = now;
      const counted = born >= warmupSeconds;
      if (counted) generated += 1;
      callAll(node, (ok) => {
        if (!counted) return;
        if (!ok) return;
        succeeded += 1;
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
          let next = place.waiting.shift();
          while (next) {
            if (!next.expired) next.start();
            next = place.busy < place.workers ? place.waiting.shift() : undefined;
          }
        });
      }
      agenda.add(now + 15, check);
    };
    agenda.add(0.1, sample);
    agenda.add(15, check);
  }

  for (let event = agenda.next(); event; event = agenda.next()) {
    if (event.time > seconds) break;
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
    events,
  };
}
