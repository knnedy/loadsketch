import { describe, expect, it } from "vitest";
import { buildTemplate, templates } from "@/lib/catalog/templates";
import { fromTopology } from "./from-topology";
import { checkGoal, type Goal } from "./goal";
import type { LoadProfile } from "./load-profile";
import { resolveGraph, type EdgeInput, type NodeInput } from "./presets";
import { finish, recordRun, withSize } from "./recording";
import { blameFor, searchReach, type Way } from "./reach";
import { answering, withCache } from "./remedies";
import type { SimGraph } from "./types";

const STEADY = { kind: "constant" } as LoadProfile;
const SPIKE: LoadProfile = { kind: "spike", startS: 60, durationS: 60, factor: 3 };
const GOAL: Goal = { percent: 99, ms: 300 };

const see = (graph: SimGraph, goal = GOAL, load: LoadProfile = STEADY) => {
  const run = recordRun(graph, load);
  const result = checkGoal(run.frames, graph, goal)!;
  return { result, blame: result.verdict === "met" ? null : blameFor(run, result) };
};

function applied(graph: SimGraph, id: string, { remedy, more }: Way): SimGraph | null {
  let next: SimGraph | null = null;
  if (remedy.kind === "machine") next = remedy.size && withSize(graph, graph, id, remedy.key, remedy.size) || null;
  else if (remedy.kind === "copies") next = remedy.count ? withSize(graph, graph, id, "instances", remedy.count) : null;
  else if (remedy.hits) next = remedy.kind === "caching" ? answering(graph, remedy.cache, remedy.hits) : withCache(graph, id, remedy.hits);
  return next && more.reduce((design, size) => withSize(design, design, size.id, size.key, size.size), next);
}

const node = (id: string, preset: NodeInput["preset"], overrides: NodeInput["overrides"]): NodeInput => ({ id, preset, overrides });
const link = (source: string, target: string): EdgeInput => ({ id: `${source}-${target}`, source, target, mode: "sync" });
const chain = (rps: number, api: object, db: object) =>
  resolveGraph({
    nodes: [node("client", "client", { rps }), node("api", "compute", { capacity: 1000, latencyMs: 10, ...api }), node("db", "database", { capacity: 1000, latencyMs: 10, ...db })],
    edges: [link("client", "api"), link("api", "db")],
  });
const ask = (graph: SimGraph, id: string, more: object = {}) =>
  finish(searchReach({ goal: GOAL, id, keys: ["capacity"], ways: false, copies: false, copied: [], ...more }, graph, STEADY));

describe("what is in the way of a goal", () => {
  it("is what loses requests, when more are lost than late", () => {
    expect(see(chain(300, {}, { capacity: 100, buffer: 5 })).blame).toEqual({ why: "lost", id: "db", grow: "db" });
  });

  it("is what takes the longest, when they are late", () => {
    expect(see(chain(97, {}, { capacity: 100, buffer: 1000 })).blame).toMatchObject({ why: "slow", id: "db", grow: "db" });
  });

  it("isn't helped by room when it only works", () => {
    expect(see(chain(10, {}, { latencyMs: 400 })).blame).toEqual({ why: "slow", id: "db", grow: null });
  });
});

describe("ways to reach a goal", () => {
  it.each(["url-shortener", "social-feed", "chat-app"])("each one that is offered gets there: %s", (id) => {
    let next = 0;
    const { nodes, edges } = buildTemplate(templates.find((item) => item.id === id)!, () => ++next, { x: 0, y: 0 });
    const graph = resolveGraph(fromTopology(nodes, edges));
    const { blame } = see(graph, GOAL, SPIKE);
    const target = blame!.grow!;
    const isStore = nodes.find((each) => each.id === target)!.data.category === "database";
    const keys = [isStore ? "capacity" : "instances"] as const;
    const ways = finish(searchReach({ goal: GOAL, id: target, keys: [...keys], ways: isStore, copies: isStore, copied: [] }, graph, SPIKE));
    const better = ways.map((way) => applied(graph, target, way)).filter((design) => design !== null);
    expect(better.length).toBeGreaterThan(0);
    for (const design of better) expect(see(design, GOAL, SPIKE).result.verdict).toBe("met");
  });

  it("makes room for the next one too", () => {
    const graph = chain(300, { capacity: 200, buffer: 5 }, { capacity: 250, buffer: 5 });
    const [way] = ask(graph, "api");
    expect(way.remedy).toMatchObject({ kind: "machine" });
    expect(way.more.map(({ id }) => id)).toEqual(["db"]);
    expect(see(applied(graph, "api", way)!).result.verdict).toBe("met");
  });

  it("says what stays in the way when nothing gets there", () => {
    const [way] = ask(chain(300, { capacity: 200, buffer: 5 }, { latencyMs: 400 }), "api");
    expect(way).toMatchObject({ remedy: { size: null }, stuck: "db" });
  });
});
