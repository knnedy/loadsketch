import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildTemplate, templates } from "@/lib/catalog/templates";
import { fromTopology } from "./from-topology";
import { atMost, climbOf, climbTo, findLimits, reached, roomFor, roomToTry } from "./limits";
import { resolveGraph, type EdgeInput, type NodeInput } from "./presets";
import { findSize, finish, recordRun, sizesToTry } from "./recording";
import type { SimGraph } from "./types";

function climb(graph: SimGraph) {
  const limits = finish(findLimits(graph));
  const load = climbTo(limits);
  const run = recordRun(atMost(graph), load);
  return { run, ...climbOf(limits, load, run) };
}
function firstRoom(graph: SimGraph) {
  const { limits } = climb(graph);
  return roomFor(graph, limits, limits[0], true);
}
const part = (id: string, overrides: NodeInput["overrides"], preset: NodeInput["preset"] = "compute") => ({ id, preset, overrides });
const link = (source: string, target: string, more: Partial<EdgeInput> = {}): EdgeInput => ({ id: `${source}-${target}`, source, target, mode: "sync", ...more });

const shop = resolveGraph({
  nodes: [
    part("client", { rps: 200 }, "client"),
    part("api", { capacity: 100, instances: 5 }),
    part("db", { capacity: 400 }, "database"),
    part("queue", { capacity: 5000 }, "queue"),
    part("worker", { capacity: 30 }),
  ],
  edges: [
    link("client", "api"),
    link("api", "db", { share: 0.5 }),
    link("api", "queue", { mode: "async", share: 0.1 }),
    link("queue", "worker"),
  ],
});

// What the real climb does has to agree with the number that was worked out.
function agrees(graph: SimGraph) {
  const { limits, run, at, stop } = climb(graph);
  if (!limits.length) return;
  const [first] = limits;
  const node = graph.nodes.find(({ id }) => id === first.id)!;
  const share = (second: number) => {
    const now = run.frames[second - 1].nodes[first.id];
    return first.kind === "rate" ? now.offered / node.rateLimit : now.utilization;
  };
  expect(share(stop)).toBeGreaterThan(0.97);
  for (const { nodes } of run.frames.slice(0, Math.max(0, at - 3))) {
    for (const { id, rateLimit } of graph.nodes) {
      expect(nodes[id].utilization).toBeLessThan(1.001);
      if (rateLimit > 0) expect(nodes[id].limited).toBeLessThan(1e-6);
    }
  }
}

describe("how much traffic a design can take", () => {
  it("says what gives first, and what would be next", () => {
    const { limits } = climb(shop);
    expect(limits.map(({ id, rate }) => [id, Math.round(rate)])).toEqual([
      ["worker", 300],
      ["api", 500],
      ["db", 800],
      ["queue", 50_000],
    ]);
    expect(limits[0].factor).toBeCloseTo(1.5);
  });

  it.each(templates)("agrees with the engine's own climb: $name", (template) => {
    let next = 0;
    const { nodes, edges } = buildTemplate(template, () => ++next, { x: 0, y: 0 });
    agrees(resolveGraph(fromTopology(nodes, edges)));
  });

  it("agrees with the engine's own climb in any design", () => {
    const parts = fc.array(
      fc.record({
        preset: fc.constantFrom("cache", "loadBalancer", "gateway", "compute", "database", "queue", "external"),
        capacity: fc.integer({ min: 5, max: 5000 }),
        instances: fc.integer({ min: 1, max: 4 }),
        maxInstances: fc.constantFrom(0, 0, 8),
        failRate: fc.constantFrom(0, 0, 0.1),
        rateLimit: fc.constantFrom(0, 0, 50, 2000),
      }),
      { minLength: 1, maxLength: 6 },
    );
    const links = fc.array(
      fc.record({ from: fc.nat(6), to: fc.nat(6), mode: fc.constantFrom("sync", "async"), share: fc.constantFrom(0.1, 0.5, 1), retries: fc.constantFrom(0, 0, 2) }),
      { minLength: 1, maxLength: 10 },
    );
    fc.assert(
      fc.property(parts, links, fc.integer({ min: 1, max: 3000 }), (some, joins, rps) => {
        const nodes = [part("n0", { rps }, "client"), ...some.map(({ preset, ...rest }, i) => part(`n${i + 1}`, rest, preset as NodeInput["preset"]))];
        const edges = new Map<string, EdgeInput>([["n0-n1", link("n0", "n1")]]);
        for (const { from, to, ...rest } of joins) {
          const [a, b] = [from % nodes.length, to % nodes.length].sort((x, y) => x - y);
          if (a !== b) edges.set(`n${a}-n${b}`, link(`n${a}`, `n${b}`, rest as Partial<EdgeInput>));
        }
        agrees(resolveGraph({ nodes, edges: [...edges.values()] }));
      }),
      { numRuns: 20 },
    );
    // Twenty whole climbs, which a busy computer needs longer for.
  }, 90_000);

  it("makes enough room for the next one to become the limit", () => {
    const patch = firstRoom(shop);
    expect(patch).toEqual({ instances: 2 });
    const nodes = shop.nodes.map((node) => (node.id === "worker" ? { ...node, ...patch } : node));
    expect(climb({ ...shop, nodes }).limits[0].id).toBe("api");
  });

  it("counts limits reached together as one", () => {
    const nodes = shop.nodes.map((node) => (node.id === "db" ? { ...node, capacity: 151 } : node));
    const graph = { ...shop, nodes };
    const { limits } = climb(graph);
    expect(reached(limits).map(({ id }) => id)).toEqual(["worker", "db"]);
    const roomier = nodes.map((node) => {
      const limit = reached(limits).find(({ id }) => id === node.id);
      return limit ? { ...node, ...roomFor(graph, limits, limit, node.id === "worker") } : node;
    });
    expect(climb({ ...graph, nodes: roomier }).limits[0].factor).toBeGreaterThan(limits[0].factor * 1.5);
  });

  it("tries a database with more traffic than it takes now, but not more than the next one does", () => {
    const small = { ...shop, nodes: shop.nodes.map((node) => (node.id === "db" ? { ...node, capacity: 100 } : node)) };
    const { limits } = climb(small);
    expect(limits.map(({ id, rate }) => [id, Math.round(rate)]).slice(0, 2)).toEqual([["db", 200], ["worker", 300]]);
    const tried = roomToTry(small, limits, "db");
    expect(tried.rate).toBeCloseTo(294, 0);
    const size = findSize("capacity", "db", tried.graph, tried.load)!;
    const { limits: after } = climb({ ...small, nodes: small.nodes.map((node) => (node.id === "db" ? { ...node, capacity: size } : node)) });
    expect(after[0]).toMatchObject({ id: "worker" });
    expect(after[0].rate).toBeGreaterThan(tried.rate);
  });

  it("waits for slow retries before it says what arrives", () => {
    const failing = resolveGraph({
      nodes: [part("client", { rps: 100 }, "client"), part("api", { capacity: 1000 }), part("bank", { capacity: 1000, failRate: 0.5 }, "external")],
      edges: [link("client", "api"), link("api", "bank", { retries: 2, backoffMs: 5000 })],
    });
    // Half fail and are sent again, and then half of those.
    expect(climb(failing).limits.find(({ id }) => id === "bank")!.demand).toBeCloseTo(175, 0);
  });

  it("counts every copy a component may add, and raises the most", () => {
    const nodes = shop.nodes.map((node) => (node.id === "worker" ? { ...node, maxInstances: 3 } : node));
    const { limits } = climb({ ...shop, nodes });
    expect(limits.map(({ id, rate }) => [id, Math.round(rate)]).slice(0, 2)).toEqual([["api", 500], ["db", 800]]);
    const tight = shop.nodes.map((node) => (node.id === "worker" ? { ...node, capacity: 10, maxInstances: 3 } : node));
    const graph = { ...shop, nodes: tight };
    expect(firstRoom(graph)).toEqual({ maxInstances: 6 });
  });

  it("starts below the limit when today's traffic is already too much", () => {
    const busy = { ...shop, nodes: shop.nodes.map((node) => (node.id === "client" ? { ...node, rps: 3000 } : node)) };
    const { limits, run, at } = climb(busy);
    expect(limits[0].factor).toBeCloseTo(0.1);
    expect(run.frames[0].totals.generated).toBeLessThan(limits[0].rate);
    expect(at).toBeGreaterThan(30);
  });

  it("counts the places that waiting for a slow call takes", () => {
    const waiting = resolveGraph({
      nodes: [
        part("client", { rps: 20 }, "client"),
        part("api", { capacity: 1000, latencyMs: 50, atOnce: 50 }),
        part("bank", { latencyMs: 450 }, "external"),
      ],
      edges: [link("client", "api"), link("api", "bank")],
    });
    agrees(waiting);
    const { limits } = climb(waiting);
    expect(limits[0]).toMatchObject({ id: "api", kind: "places" });
    // 50 places, half a second each.
    expect(limits[0].rate).toBeCloseTo(100, 0);
    expect(roomFor(waiting, limits, limits[0], true)).toEqual({ instances: 2 });
    expect(roomFor(waiting, limits, limits[0], false)).toEqual({ atOnce: 100 });
  });

  it("finds that slow functions take fewer requests, and what limit they need", () => {
    const functions = resolveGraph({
      nodes: [
        part("client", { rps: 400 }, "client"),
        { id: "fn", preset: "compute", defaults: { capacity: Infinity, latencyMs: 100, atOnce: 1000 }, overrides: { latencyMs: 5000 } },
      ],
      edges: [link("client", "fn")],
    });
    const { limits } = climb(functions);
    expect(limits[0]).toMatchObject({ id: "fn", kind: "places" });
    expect(limits[0].rate).toBeCloseTo(200, 6);
    const run = recordRun(functions, { kind: "constant" });
    expect(run.frames[200].nodes.fn.served).toBeCloseTo(200, 6);
    expect(sizesToTry(functions.nodes[1], run.frames, false)).toEqual(["atOnce"]);
    const atOnce = findSize("atOnce", "fn", functions, { kind: "constant" })!;
    // 400 a second for 5 seconds are 2,000 at once, and some room.
    expect(atOnce).toBeGreaterThanOrEqual(2000);
    expect(atOnce).toBeLessThan(3200);
  });

  it("finds nothing when no traffic arrives", () => {
    const { limits, load } = climb({ ...shop, edges: [] });
    expect(limits).toEqual([]);
    expect(load).toEqual({ kind: "constant" });
  });
});
