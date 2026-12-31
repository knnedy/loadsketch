import { describe, expect, it } from "vitest";
import { changesBetween } from "./changes";
import { idleCopies } from "./copies";
import { findingsOf } from "./findings";
import { fromTopology } from "./from-topology";
import { alongWith, findLimits } from "./limits";
import { resolveGraph, type GraphInput, type NodeInput, type NodeOverrides } from "./presets";
import { baseOf, profileFor } from "./profiles";
import { findSize, finish, limitOf, recordRun } from "./recording";
import { sanitizeRunSettings, type Outage } from "./run-settings";

const STEADY = { kind: "constant" } as const;

function chain(nodes: NodeInput[], modes: Record<string, "sync" | "async"> = {}): GraphInput {
  return {
    nodes,
    edges: nodes.slice(1).map(({ id }, i) => ({ id, source: nodes[i].id, target: id, mode: modes[id] ?? "sync" })),
  };
}
const client = (rps: number, overrides: NodeOverrides = {}): NodeInput => ({ id: "client", preset: "client", overrides: { rps, ...overrides } });
const api = (overrides: NodeOverrides = {}): NodeInput => ({ id: "api", preset: "compute", overrides: { capacity: 100, instances: 3, ...overrides } });
const db = (instances: number, overrides: NodeOverrides = {}): NodeInput => ({
  id: "db", preset: "database", defaults: { oneWriter: true }, overrides: { capacity: 1000, instances, ...overrides },
});
const play = (input: GraphInput, outages: Outage[] = []) => {
  const run = recordRun(resolveGraph(input), STEADY, outages);
  return { run, at: (second: number, id: string) => run.frames[second - 1].nodes[id] };
};
const lost = (copies: number, id = "api"): Outage[] => [{ id, from: 60, until: 120, copies }];

describe("losing some copies", () => {
  it("fails their part until it is noticed, and then only makes it smaller", () => {
    const { at } = play(chain([client(150), api()]), lost(1));
    expect(at(60, "api").lost).toBeUndefined();
    expect(at(64, "api")).toMatchObject({ lost: 1, copies: 2, down: false });
    expect(at(64, "api").unavailable).toBeCloseTo(50);
    expect(at(70, "api").dropped).toBe(0);
    expect(limitOf(resolveGraph(chain([client(150), api()])).nodes[1], at(70, "api"))).toBeCloseTo(200);
    // Back at 120, and used again 7.5 seconds later.
    expect(at(123, "api")).toMatchObject({ limit: 200 });
    expect(at(130, "api").limit).toBeUndefined();
  });

  it("is the same as being down when it was the last one", () => {
    const { at } = play(chain([client(50), api({ instances: 2 })]), lost(2));
    expect(at(90, "api")).toMatchObject({ down: true, served: 0 });
  });

  it("is noticed by the load balancer in front, in its own time", () => {
    const lb = { id: "lb", preset: "loadBalancer" as const, overrides: { noticeS: 30, returnS: 5 } };
    const { at } = play(chain([client(150), lb, api()]), lost(1));
    expect(at(88, "api").unavailable).toBeCloseTo(50);
    expect(at(92, "api").unavailable).toBe(0);
  });

  it("empties a part of a cache, and sends that part on", () => {
    const cache = { id: "cache", preset: "cache" as const, overrides: { instances: 4, hitRatio: 0.8, items: 2000 } };
    const { at } = play(chain([client(100), cache, db(1)]), lost(1, "cache"));
    expect(at(64, "cache").unavailable).toBe(0);
    expect(at(64, "db").offered).toBeCloseTo(25 + 75 * 0.2);
    expect(at(68, "cache").hits! / 0.8).toBeCloseTo(0.75, 1);
    expect(at(110, "db").offered).toBeLessThan(at(68, "db").offered);
  });

  it("makes a component that adds copies start another", () => {
    const { at, run } = play(chain([client(100), api({ maxInstances: 6 })]), lost(1));
    expect(Math.max(...run.frames.map(({ nodes }) => nodes.api.starting ?? 0))).toBe(1);
    expect(at(115, "api").copies).toBe(3);
    expect(Math.max(...run.frames.map(({ nodes }) => nodes.api.copies!))).toBeLessThanOrEqual(6);
  });

  it("says what happened", () => {
    const names = new Map([["api", "API"]]);
    const { problem } = findingsOf(play(chain([client(150), api()]), lost(1)).run, names);
    expect(problem).toMatchObject({ cause: "down", title: "API loses a copy at 1:01", fix: { kind: "revive", id: "api" } });
    expect(problem!.why).toMatch(/^1 of its 3 copies went down\. .* noticed after 8 seconds\./);
    const full = findingsOf(play(chain([client(280), api({ buffer: 5 })]), lost(1)).run, names);
    expect(full.problem!.why).toContain("copies");
  });

  it("is kept with the project, checked like everything else", () => {
    const clean = (copies: unknown) => sanitizeRunSettings({ outages: [{ id: "a", from: 1, until: 2, copies }] }).outages[0];
    expect(clean(2)).toEqual({ id: "a", from: 1, until: 2, copies: 2 });
    for (const bad of [0, -1, "2", NaN, 1e9, null]) expect(clean(bad)).toEqual({ id: "a", from: 1, until: 2 });
    const graph = resolveGraph(chain([client(150), api()]));
    const tested = (outages: Outage[]) => ({ graph, names: new Map([["api", "API"]]), load: STEADY, outages });
    expect(changesBetween(tested([]), tested(lost(1)))[0].text).toBe("1 copy down 1:00 to 2:00");
  });
});

describe("copies of a database", () => {
  const most = (instances: number, reading: number) => limitOf(resolveGraph(chain([client(10, { reading }), db(instances)])).nodes[1]);

  it("only add what reading they take over", () => {
    expect(most(1, 0.5)).toBeCloseTo(1000);
    expect(most(3, 1)).toBeCloseTo(3000);
    expect(most(3, 0)).toBeCloseTo(1000);
    expect(most(2, 0.5)).toBeCloseTo(1333, 0);
    expect(most(100, 0.9)).toBeLessThan(10_000);
  });

  it("get more writes than the client sends once a cache answers the reading", () => {
    const cache = { id: "cache", preset: "cache" as const, overrides: { hitRatio: 0.8 } };
    const { run, at } = play(chain([client(100), cache, db(2)]));
    expect(run.graph.nodes[2].reading).toBeCloseTo(0.75);
    expect(at(10, "db").reading).toBeCloseTo(0.75);
  });

  it("only write what comes from a queue", () => {
    const queue = { id: "queue", preset: "queue" as const };
    const { run } = play(chain([client(100), queue, api(), db(2)], { queue: "async" }));
    expect(run.graph.nodes[3].reading).toBe(0);
    expect(limitOf(run.graph.nodes[3])).toBeCloseTo(1000);
  });

  it("are what the limit of a design goes by", () => {
    const [limit] = finish(findLimits(resolveGraph(chain([client(100, { reading: 0.5 }), db(2)]))));
    expect(limit).toMatchObject({ id: "db", kind: "size" });
    expect(limit.rate).toBeCloseTo(1333, 0);
  });

  it("lose a copy that reads, so writing goes on", () => {
    const { at } = play(chain([client(100, { reading: 0 }), db(3)]), lost(1, "db"));
    expect(at(64, "db").unavailable).toBe(0);
  });

  it("are not a thing for SQLite, also in an older design", () => {
    expect(profileFor("sqlite", "database").alone).toBe(true);
    expect(baseOf("postgresql", "database").oneWriter).toBe(true);
    expect(baseOf("cassandra", "database").oneWriter).toBe(false);
    const { nodes } = fromTopology([{ id: "a", data: { componentId: "sqlite", category: "database", instances: 5 } }], []);
    expect(nodes[0].overrides!.instances).toBeUndefined();
  });
});

describe("partitions", () => {
  const design = (copies: number, partitions: number, rps = 500, buffer = 1_000_000) =>
    chain([client(rps), { id: "log", preset: "queue", overrides: { partitions, buffer } }, api({ instances: copies, capacity: 50 })], { log: "async" });

  it("are the most workers that get anything", () => {
    for (const [copies, partitions, takes] of [[4, 4, 200], [8, 4, 200], [3, 4, 150], [8, 0, 400]]) {
      const { run, at } = play(design(copies, partitions));
      expect(at(200, "api").served).toBeCloseTo(takes, 0);
      expect(at(200, "api").utilization).toBeCloseTo(1, 1);
      expect(limitOf(run.graph.nodes[2])).toBeCloseTo(takes, 0);
    }
  });

  it("are given as the reason", () => {
    const { run, at } = play(design(8, 4, 500, 1000));
    expect(idleCopies(run.graph.nodes[2], at(10, "api"))).toBe(4);
    const { problem } = findingsOf(run, new Map([["log", "Kafka"], ["api", "Worker"]]));
    expect(problem!.why).toContain("It has 4 partitions, so only 4 of the 8 copies get work.");
    expect(problem!.fix).toEqual({ kind: "grow", id: "api" });
  });

  it("grow along with the workers", () => {
    const graph = resolveGraph(design(8, 4, 300, 1000));
    // Six of 50 a second would do, and a quarter more leaves room.
    expect(findSize("instances", "api", graph, STEADY, [], "log")).toBe(8);
    expect(alongWith(graph, "api", { instances: 8 })).toMatchObject([{ partitions: 8 }]);
    expect(alongWith(graph, "api", { instances: 4 })).toEqual([]);
    expect(finish(findLimits(graph)).find(({ id }) => id === "api")!.rate).toBeCloseTo(200, 0);
  });
});
