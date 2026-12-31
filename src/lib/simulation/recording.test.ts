import { describe, expect, it } from "vitest";
import { fromTopology } from "@/lib/simulation/from-topology";
import { resolveGraph } from "@/lib/simulation/presets";
import type { SimNode } from "@/lib/simulation/types";
import { validateTopology } from "@/lib/topology/io";
import { boxOf } from "@/lib/topology/placement";
import { findingsOf } from "./findings";
import { cardOf, isArea, isPart, lookOf } from "@/lib/topology/kinds";
import { findSize, readingOf, recordRun } from "./recording";
import type { Outage } from "./run-settings";
import { sample, SPIKE } from "@/lib/topology/sample";

const DB = "postgresql-5";
const API = "api-server-3";
const QUEUE = "rabbitmq-6";
const names = new Map(
  sample.nodes.filter(isPart).map((node) => [node.id, node.data.label]),
);
const base = resolveGraph(fromTopology(sample.nodes, sample.edges));
const change = (id: string, config: Partial<SimNode>) => ({
  ...base,
  nodes: base.nodes.map((n) => (n.id === id ? { ...n, ...config } : n)),
});
const link = (target: string, config: object) => ({
  ...base,
  edges: base.edges.map((e) => (e.target === target ? { ...e, ...config } : e)),
});
const find = (graph = base, factor = 3, outages: Outage[] = []) => {
  const run = recordRun(graph, { ...SPIKE, factor } as typeof SPIKE, outages);
  return { run, ...findingsOf(run, names) };
};
const calm = resolveGraph(fromTopology(sample.nodes, sample.edges));
calm.nodes = calm.nodes.map((n) => (n.id === DB ? { ...n, capacity: 900 } : n));

describe("what went wrong", () => {
  it("says what broke first and why, in numbers from the run", () => {
    const { problem, run } = find();
    expect(problem).toMatchObject({
      id: DB,
      cause: "full",
      title: "PostgreSQL runs out of room at 1:04",
      why: "It gets up to 600/s but can handle 300/s. The 1K requests it can keep waiting filled up in 4 seconds.",
    });
    const at = (second: number) => run.frames[second - 1].nodes[DB];
    expect(at(60).offered).toBeLessThanOrEqual(300);
    expect(at(61).offered).toBeGreaterThan(300);
    expect(at(problem!.second).dropped).toBeGreaterThan(0);
    expect(at(problem!.second - 2).dropped).toBe(0);
  });

  it("notes the backlog and what is close to its limit", () => {
    const { notes, run } = find();
    expect(notes.map((note) => note.name)).toEqual([
      "RabbitMQ",
      "API server",
      "Order worker",
    ]);
    expect(notes[0].text).toMatch(/^Up to [\d.]+K waiting$/);
    expect(notes[1].text).toBe("88% busy at most");
    const queues = run.frames.map((frame) => frame.nodes["rabbitmq-6"].queue);
    expect(queues[notes[0].second - 1]).toBe(Math.max(...queues));
  });

  it("explains a component with no waiting line, and lists later failures", () => {
    const { problem, notes } = find(change(API, { buffer: 0 }), 6);
    expect(problem!.id).toBe(API);
    expect(problem!.why).toMatch(/no waiting line/);
    expect(notes[0]).toMatchObject({ target: { id: DB }, tone: "hot" });
  });

  it("blames a full queue on the worker that can't keep up", () => {
    const worker = base.edges.find((e) => e.source === QUEUE)!.target;
    const slow = {
      ...base,
      nodes: base.nodes.map((n) =>
        n.id === worker ? { ...n, capacity: 50, instances: 1 }
        : n.id === QUEUE ? { ...n, buffer: 1000, capacity: 5000 }
        : n.id === DB ? { ...n, capacity: 5000 }
        : n,
      ),
    };
    const { problem } = find(slow);
    expect(problem).toMatchObject({
      id: QUEUE,
      cause: "full",
      fix: { kind: "grow", id: worker },
    });
    expect(problem!.why).toMatch(
      /^It gets up to [\d.]+K?\/s, but Order worker only takes 50\/s\. The 1K messages it can keep filled up in \d+ seconds?\.$/,
    );
    const size = findSize("instances", worker, slow, SPIKE, [], QUEUE)!;
    expect(size).toBeGreaterThan(1);

    const outage = { id: worker, from: 20, until: 200 };
    const stopped = find(slow, 1, [outage]).problem!;
    expect(stopped.fix).toEqual({ kind: "revive", id: worker });
    expect(stopped.why).toMatch(/while Order worker is down/);
  });

  it("says so when a queue fills up because its jobs fail", () => {
    const worker = base.edges.find((e) => e.source === QUEUE)!.target;
    const failing = (failRate: number, spike = 3) =>
      find({
        ...base,
        nodes: base.nodes.map((n) =>
          n.id === worker ? { ...n, failRate }
          : n.id === QUEUE ? { ...n, buffer: 1000, capacity: 5000 }
          : n.id === DB ? { ...n, capacity: 5000 }
          : n,
        ),
      }, spike);
    const some = failing(0.8);
    expect(some.problem).toMatchObject({ id: QUEUE, fix: { kind: "grow", id: worker } });
    expect(some.problem!.why).toMatch(/^80% of the jobs Order worker takes fail and go back in the queue/);
    const all = failing(1);
    expect(all.problem).toMatchObject({ id: QUEUE, fix: null });
    expect(all.problem!.why).toMatch(/^Every job Order worker takes fails and goes back/);
    const few = failing(0.1, 1);
    expect(few.problem).toBeNull();
    expect(few.notes).toContainEqual(
      expect.objectContaining({ name: "Jobs for Order worker", text: expect.stringMatching(/^[\d.]+K? failed, tried again$/) }),
    );
  });

  it("explains an outage", () => {
    const outage = { id: DB, from: 90, until: 120 };
    const { problem, run } = find(calm, 3, [outage]);
    expect(problem).toMatchObject({ id: DB, cause: "down" });
    expect(problem!.title).toMatch(/^PostgreSQL is down from 1:3\d$/);
    expect(problem!.why).toMatch(/^You took it down for 0:30\./);
    const down = run.frames.map((frame) => frame.nodes[DB].down);
    expect(down.filter(Boolean)).toHaveLength(30);
    expect(down[88]).toBe(false);
    expect(down[95]).toBe(true);
    expect(down[125]).toBe(false);
  });

  it("explains a rate limit, a timeout and an error rate", () => {
    const limited = find(change(API, { rateLimit: 1500, rateBurst: 100 }));
    expect(limited.problem).toMatchObject({ id: API, cause: "limit" });
    expect(limited.problem!.why).toMatch(/lets 1\.5K\/s through/);
    const waiting = find(change(DB, { timeoutMs: 500, buffer: 100000 }));
    expect(waiting.problem).toMatchObject({ id: DB, cause: "timeout" });
    const flaky = find({
      ...calm,
      nodes: calm.nodes.map((n) => (n.id === DB ? { ...n, failRate: 0.05 } : n)),
    });
    expect(flaky.problem).toMatchObject({ id: DB, cause: "errors" });
    expect(flaky.problem!.why).toMatch(/fail 5% of requests/);
    expect(flaky.problem!.covered).toBeUndefined();
    expect(flaky.lost).toBeGreaterThan(1);
  });

  it("raises no alarm when trying again saved every request", () => {
    const { problem, lost, notes } = find({
      nodes: calm.nodes.map((n) => (n.id === DB ? { ...n, failRate: 0.02 } : n)),
      edges: calm.edges.map((e) => (e.target === DB ? { ...e, retries: 5 } : e)),
    });
    expect(lost).toBeLessThan(1);
    expect(problem).toMatchObject({ id: DB, cause: "errors", covered: true });
    expect(problem!.title).toMatch(/nothing is lost$/);
    // Whole requests only.
    for (const { text } of notes) expect(text).not.toMatch(/\d\.\d+ extra/);
  });

  it("counts as lost every request that got no answer, whatever the reason", () => {
    for (const { run, answered, lost } of [
      find(change(DB, { failRate: 0.5 })),
      find(link(DB, { retries: 3 })),
      find(change(API, { rateLimit: 1500, rateBurst: 100 })),
    ]) {
      const { generated, lost: handedOff } = run.summary!;
      expect(lost).toBeGreaterThan(1);
      expect(lost - handedOff).toBeCloseTo(generated * (1 - answered), 3);
    }
  });

  it("puts what broke during the run before a constant error rate", () => {
    const { problem } = find(change("redis-4", { failRate: 0.1 }));
    expect(problem!.id).toBe(DB);
  });

  it("notes breakers and retries on the link they belong to", () => {
    const { notes } = find(
      link(DB, { retries: 2, breakerThreshold: 0.3, breakerCooldownMs: 5000 }),
    );
    const edge = { kind: "edge", id: "redis-4>postgresql-5" };
    const mine = notes.filter((note) => note.target.kind === "edge");
    expect(mine.map((note) => note.target)).toEqual([edge, edge]);
    expect(mine[0].text).toMatch(/^Breaker opened/);
    expect(mine[1].text).toMatch(/extra from retries$/);
  });

  it("stays quiet when nothing broke or nothing can run", () => {
    const fixed = find(calm);
    expect(fixed).toMatchObject({ problem: null, lost: 0, answered: 1 });
    expect(find({ nodes: [], edges: [] })).toMatchObject({
      problem: null,
      notes: [],
    });
  });
});

describe("finding the right size", () => {
  it("suggests a capacity with room to spare", () => {
    const capacity = findSize("capacity", DB, base, SPIKE)!;
    const { problem, run } = find(change(DB, { capacity }));
    expect(problem).toBeNull();
    const busiest = Math.max(
      ...run.frames.map((frame) => frame.nodes[DB].utilization),
    );
    expect(busiest).toBeGreaterThan(0.6);
    expect(busiest).toBeLessThan(0.8);
  });

  it("suggests whole copies", () => {
    const instances = findSize("instances", API, base, { ...SPIKE, factor: 6 } as typeof SPIKE)!;
    expect(Number.isInteger(instances)).toBe(true);
    expect(instances).toBeGreaterThan(2);
    const { run } = find(change(API, { instances }), 6);
    expect(
      run.summary!.nodes.find((n) => n.id === API)!.firstRefusedAt,
    ).toBeNull();
  });

  it("gives up when size is not the cause", () => {
    const outage = [{ id: DB, from: 30, until: 60 }];
    expect(findSize("capacity", DB, base, SPIKE, outage)).toBeNull();
  });
});

describe("the starting diagram", () => {
  it("shows losing, waiting, busy and fine at the same time", () => {
    const { run } = find();
    const at = (id: string) =>
      readingOf(
        base.nodes.find((n) => n.id === id)!,
        run.frames[99].nodes[id],
      );
    expect(at(DB).value).toMatch(/^Losing /);
    expect(at("rabbitmq-6").value).toMatch(/ waiting$/);
    expect(at(API).health).toBe("warm");
    expect(at("redis-4").health).toBe("fine");
  });

  it("is a diagram the real app would accept", () => {
    const { nodes, edges } = validateTopology(JSON.parse(JSON.stringify(sample)));
    expect(nodes).toHaveLength(sample.nodes.length);
    expect(edges).toHaveLength(sample.edges.length);
  });

  it("keeps everything apart, and cards inside their group", () => {
    const drawn = sample.nodes.map((node) =>
      isPart(node)
        ? { ...node, measured: cardOf(lookOf(node.data).preset) }
        : node,
    );
    const boxes = drawn.map((node) => ({ node, box: boxOf(node, drawn) }));
    const cards = boxes.filter(({ node }) => !isArea(node));
    cards.forEach(({ box: a, node }, i) => {
      cards.slice(i + 1).forEach(({ box: b }) => {
        const apart =
          a.x + a.width < b.x ||
          b.x + b.width < a.x ||
          a.y + a.height < b.y ||
          b.y + b.height < a.y;
        expect(apart).toBe(true);
      });
      const area = boxes.find((item) => item.node.id === node.parentId)?.box;
      if (!area) return;
      expect(a.x + a.width).toBeLessThan(area.x + area.width);
      expect(a.y + a.height).toBeLessThan(area.y + area.height);
    });
  });
});
