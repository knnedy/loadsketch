import { describe, expect, it } from "vitest";
import { orderGraph } from "./graph";
import { resolveGraph, type EdgeInput, type NodeInput } from "./presets";
import { DT, createState, step } from "./step";
import type { Frame } from "./types";

type Down = (tick: number) => string[];

function run(
  nodes: NodeInput[],
  edges: EdgeInput[],
  ticks: number,
  down: Down = () => [],
): Frame[] {
  const graph = resolveGraph({ nodes, edges });
  const ordered = orderGraph(graph);
  if (!ordered.ok) throw new Error(ordered.error);
  let state = createState();
  return Array.from({ length: ticks }, (_, i) => {
    const faults = new Set(down(i + 1));
    const result = step(graph, ordered.order, state, 1, faults);
    state = result.state;
    return result.frame;
  });
}

const near = (actual: number, expected: number) =>
  expect(actual).toBeCloseTo(expected, 6);
const client = (rps = 200, id = "client"): NodeInput => ({
  id,
  preset: "client",
  overrides: { rps },
});
const queue = (overrides: NodeInput["overrides"] = {}, id = "queue"): NodeInput => ({
  id,
  preset: "queue",
  overrides,
});
const worker = (
  capacity: number,
  id = "worker",
  overrides: NodeInput["overrides"] = {},
): NodeInput => ({
  id,
  preset: "compute",
  overrides: { capacity, buffer: 0, ...overrides },
});
const link = (
  source: string,
  target: string,
  extra: Partial<EdgeInput> = {},
): EdgeInput => ({ id: `${source}-${target}`, source, target, mode: "sync", ...extra });
const total = (frames: Frame[], pick: (frame: Frame) => number) =>
  frames.reduce((sum, frame) => sum + pick(frame) * DT, 0);
const lost = (frames: Frame[]) =>
  total(frames, ({ totals }) => totals.lost + totals.dropped);

const pipe = [link("client", "queue"), link("queue", "worker")];

describe("a queue in front of a worker that is too slow", () => {
  const frames = run([client(), queue(), worker(100)], pipe, 1200);

  it("keeps what the worker can't take, and loses nothing", () => {
    near(frames[99].nodes.queue.queue, 1000);
    near(frames[99].nodes.worker.offered, 100);
    near(frames[99].nodes.worker.dropped, 0);
    near(lost(frames.slice(0, 1000)), 0);
  });

  it("refuses new messages only once it is full", () => {
    near(frames[999].nodes.queue.queue, 10_000);
    near(frames[1100].nodes.queue.dropped, 100);
    near(frames[1100].nodes.worker.served, 100);
  });

  it("does not hold on to messages when the worker keeps up", () => {
    const calm = run([client(), queue(), worker(300)], pipe, 50);
    for (const frame of calm) {
      near(frame.nodes.queue.queue, 0);
      near(frame.nodes.worker.served, 200);
    }
  });

  it("paces the worker to its rate limit", () => {
    const limited = worker(1000, "worker", { rateLimit: 50, rateBurst: 5 });
    const last = run([client(), queue(), limited], pipe, 100).at(-1)!;
    near(last.nodes.worker.served, 50);
    near(last.totals.throttled, 0);
  });

  it("lets messages expire while they wait", () => {
    const short = queue({ timeoutMs: 1000 });
    const last = run([client(), short, worker(100)], pipe, 200).at(-1)!;
    near(last.nodes.queue.timedOut, 100);
    near(last.totals.lost, 100);
  });
});

describe("a queue whose worker goes down", () => {
  const frames = run([client(), queue(), worker(400)], pipe, 200, (tick) =>
    tick > 50 && tick <= 100 ? ["worker"] : [],
  );

  it("holds everything, then catches up", () => {
    near(frames[99].nodes.queue.queue, 1000);
    near(frames[99].nodes.worker.unavailable, 0);
    near(frames[100].nodes.worker.served, 400);
    near(frames[149].nodes.queue.queue, 0);
    near(lost(frames), 0);
    near(
      total(frames, ({ nodes }) => nodes.worker.served),
      total(frames, ({ totals }) => totals.generated),
    );
  });
});

describe("a job that fails", () => {
  const done = (frames: Frame[], id = "worker") =>
    total(frames, ({ nodes }) => nodes[id].served * nodes[id].success);

  it("is tried again until it works", () => {
    const flaky = worker(1000, "worker", { failRate: 0.5 });
    const frames = run([client(), queue(), flaky], pipe, 300);
    // Each message takes two tries on average.
    near(frames[299].nodes.worker.offered, 400);
    near(frames[299].edges["queue-worker"].retry, 200);
    near(frames[299].nodes.queue.returned!, 200);
    near(lost(frames), 0);
    expect(done(frames)).toBeCloseTo(6000 - 20, 0);
  });

  it("fills the queue when none ever works, and then new messages are refused", () => {
    const broken = worker(400, "worker", { failRate: 1 });
    const frames = run([client(), queue({ buffer: 1000 }), broken], pipe, 200);
    near(lost(frames.slice(0, 48)), 0);
    near(frames[199].nodes.queue.dropped, 200);
    near(frames[199].nodes.worker.offered, 400);
    near(done(frames), 0);
    near(1000, frames[199].nodes.queue.queue);
  });

  it("waits out an outage of what the worker calls", () => {
    const frames = run(
      [client(), queue(), worker(1000), worker(1000, "mail")],
      [...pipe, link("worker", "mail")],
      200,
      (tick) => (tick > 50 && tick <= 100 ? ["mail"] : []),
    );
    near(frames[99].nodes.queue.queue + frames[99].nodes.queue.returned! * DT, 1000);
    near(frames[199].nodes.queue.queue, 0);
    near(done(frames), 4000);
    // The calls to what is down are refused, but no job is lost.
    near(total(frames, ({ totals }) => totals.lost), 0);
  });

  it("goes back only for the reader that failed it", () => {
    const readers = [worker(1000, "good"), worker(1000, "bad", { failRate: 0.5 })];
    const edges = [link("client", "queue"), link("queue", "good"), link("queue", "bad")];
    const frames = run([client(), queue(), ...readers], edges, 300);
    near(frames[299].nodes.good.offered, 200);
    near(frames[299].nodes.bad.offered, 400);
    expect(done(frames, "bad")).toBeCloseTo(6000 - 20, 0);
  });

  it("goes back when it gives up waiting for the worker", () => {
    const line = worker(100, "worker", { buffer: 400, timeoutMs: 1000 });
    const others = [client(), client(95, "people"), worker(1000, "front"), queue(), line];
    const frames = run(others, [...pipe, link("people", "front"), link("front", "worker")], 300);
    near(total(frames, ({ totals }) => totals.lost), 0);
  });
});

describe("a queue with several readers", () => {
  const nodes = [client(), queue(), worker(400, "a"), worker(400, "b")];
  const edges = [link("client", "queue"), link("queue", "a"), link("queue", "b")];
  const outage: Down = (tick) => (tick > 50 && tick <= 100 ? ["b"] : []);

  it("gives each one every message, and holds only what one still needs", () => {
    const frames = run(nodes, edges, 200, outage);
    near(frames[99].nodes.a.served, 200);
    near(frames[99].nodes.queue.queue, 1000);
    near(frames[149].nodes.queue.queue, 0);
    for (const id of ["a", "b"]) {
      near(total(frames, (frame) => frame.nodes[id].served), 4000);
    }
  });

  it("keeps serving the others when one falls so far behind that it is full", () => {
    const small = [client(), queue({ buffer: 100 }), ...nodes.slice(2)];
    const frames = run(small, edges, 100, outage);
    near(frames[99].nodes.a.served, 200);
    near(frames[99].nodes.queue.queue, 100);
    near(frames[99].nodes.queue.dropped, 200);
  });

  it("hands work to whoever has room when they share it", () => {
    const shared = [client(), queue({ fanout: "split" }), ...nodes.slice(2)];
    const frames = run(shared, edges, 200, outage);
    near(frames[10].nodes.a.served, 100);
    near(frames[99].nodes.a.served, 200);
    near(frames[99].nodes.queue.queue, 0);
    near(lost(frames), 0);
  });

  it("sends only a reader's part of the messages", () => {
    const some = [edges[0], edges[1], link("queue", "b", { share: 0.25 })];
    const frames = run([client(), queue(), worker(400, "a"), worker(25, "b")], some, 100);
    near(frames[99].nodes.a.served, 200);
    near(frames[99].nodes.b.served, 25);
    near(frames[99].nodes.queue.queue, 1000);
  });
});

describe("a worker with other traffic", () => {
  it("takes from the queue only what it has room for", () => {
    const frames = run(
      [client(), client(80, "people"), worker(1000, "front"), queue(), worker(100)],
      [...pipe, link("people", "front"), link("front", "worker")],
      100,
    );
    const { worker: busy } = frames[99].nodes;
    near(busy.served, 100);
    near(busy.dropped, 0);
    near(frames[99].edges["front-worker"].flow, 80);
    near(frames[99].edges["queue-worker"].flow, 20);
  });

  it("shares its room between two queues", () => {
    const frames = run(
      [client(), queue({}, "one"), queue({}, "two"), worker(100)],
      [
        link("client", "one"),
        link("client", "two"),
        link("one", "worker"),
        link("two", "worker"),
      ],
      200,
    );
    near(frames[199].edges["one-worker"].flow, 50);
    near(frames[199].edges["two-worker"].flow, 50);
    near(lost(frames), 0);
  });
});

describe("queues that lead to queues", () => {
  it("back up one after the other", () => {
    const frames = run(
      [client(), queue({}, "first"), queue({ buffer: 500 }, "second"), worker(100)],
      [link("client", "first"), link("first", "second"), link("second", "worker")],
      300,
    );
    expect(frames[299].nodes.second.queue).toBeGreaterThan(480);
    near(frames[299].nodes.worker.served, 100);
    expect(frames[299].nodes.first.queue).toBeGreaterThan(2400);
    near(lost(frames), 0);
  });

  it("run when the worker sends work back round to its own queue", () => {
    const nodes = [client(), worker(300), queue()];
    const edges = [...pipe, link("worker", "queue", { mode: "async", share: 0.5 })];
    const frames = run(nodes, edges, 600, (tick) =>
      tick > 100 && tick <= 150 ? ["worker"] : [],
    );
    near(frames[149].nodes.worker.served, 0);
    expect(frames[149].nodes.queue.queue).toBeGreaterThan(900);
    expect(frames[599].nodes.queue.queue).toBeGreaterThan(3500);
    near(frames[599].nodes.worker.served, 300);
    near(lost(frames), 0);
  });
});
