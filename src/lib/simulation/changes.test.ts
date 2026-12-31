import { describe, expect, it } from "vitest";
import { changesBetween, type Tested } from "./changes";
import { STEADY } from "./load-profile";
import { resolveGraph, type EdgeInput, type NodeInput } from "./presets";

const nodes: NodeInput[] = [
  { id: "c", preset: "client" },
  { id: "api", preset: "compute" },
  { id: "db", preset: "database" },
];
const edges: EdgeInput[] = [
  { id: "1", source: "c", target: "api", mode: "sync" },
  { id: "2", source: "api", target: "db", mode: "sync" },
];
const names = new Map([["c", "Clients"], ["api", "API"], ["db", "Postgres"], ["r", "Redis"]]);
const tested = (over: Partial<Tested> & { nodes?: NodeInput[]; edges?: EdgeInput[] } = {}): Tested => ({
  graph: resolveGraph({ nodes: over.nodes ?? nodes, edges: over.edges ?? edges }),
  names,
  load: STEADY,
  outages: [],
  ...over,
});
const set = (id: string, overrides: NodeInput["overrides"]) =>
  nodes.map((node) => (node.id === id ? { ...node, overrides } : node));
const link = (id: string, patch: Partial<EdgeInput>) =>
  edges.map((edge) => (edge.id === id ? { ...edge, ...patch } : edge));
const said = (now: Tested, before = tested()) =>
  changesBetween(before, now).map(({ subject, text }) => `${subject}: ${text}`);

describe("what changed between two runs", () => {
  it("is nothing for the same design, whatever its names and order", () => {
    expect(said(tested({ names: new Map([["api", "Server"]]), nodes: [...nodes].reverse(), edges: [...edges].reverse() }))).toEqual([]);
  });

  it("says a setting with its old and new value", () => {
    expect(said(tested({ nodes: set("api", { instances: 3 }) }))).toEqual(["API: copies 1 → 3"]);
    expect(said(tested({ nodes: set("api", { instances: 2, maxInstances: 8, startupS: 90 }) }))).toEqual(["API: copies 1 → 2 to 8"]);
    expect(said(tested({ nodes: set("db", { rateLimit: 1200 }) }))).toEqual(["Postgres: rate limit off → 1,200/s"]);
    expect(said(tested({ nodes: set("c", { rps: 101 }) }))).toEqual(["Clients: sends 100/s → 101/s"]);
    expect(said(tested({ edges: link("2", { share: 0.1 }) }))).toEqual(["API to Postgres: used by 100% → 10%"]);
  });

  it("leaves out settings that do nothing", () => {
    expect(said(tested({ nodes: set("db", { rateBurst: 50 }) }))).toEqual([]);
    expect(said(tested({ edges: link("2", { backoffMs: 900, breakerCooldownMs: 900 }) }))).toEqual([]);
    expect(said(tested({ edges: link("2", { retries: 2, backoffMs: 900 }) }))).toEqual(["API to Postgres: tries again never → 2×"]);
    expect(said(tested({ edges: link("2", { retryLimit: 0.1 }) }))).toEqual([]);
  });

  it("puts traffic and outages first", () => {
    const now = tested({
      nodes: set("api", { instances: 2 }),
      load: { kind: "spike", startS: 60, durationS: 30, factor: 3 },
      outages: [{ id: "db", from: 60, until: 120 }],
    });
    expect(said(now)).toEqual([
      "Traffic: steady → 3× spike",
      "Postgres: taken down 1:00 to 2:00",
      "API: copies 1 → 2",
    ]);
    expect(said(tested({ ...now, outages: [] }), now)).toEqual(["Postgres: brought back"]);
    const later = tested({ ...now, load: { kind: "spike", startS: 90, durationS: 30, factor: 3 } });
    expect(said(later, now)).toEqual(["Traffic: 3× spike at 1:00 for 30 s → at 1:30 for 30 s"]);
  });

  it("says what came and went, without the links that came with it", () => {
    const now = tested({
      nodes: [...nodes, { id: "r", preset: "cache" }],
      edges: [edges[0], { id: "3", source: "api", target: "r", mode: "sync" }, { id: "4", source: "r", target: "db", mode: "sync" }],
    });
    expect(said(now)).toEqual(["Redis: added", "API to Postgres: link removed"]);
    expect(said(tested(), now)).toEqual(["Redis: removed", "API to Postgres: linked"]);
  });

  it("takes a link drawn again as the same link", () => {
    expect(said(tested({ edges: link("2", { id: "9" }) }))).toEqual([]);
    expect(said(tested({ edges: link("2", { id: "9", mode: "async" }) }))).toEqual(["API to Postgres: after sending waits → moves on"]);
  });

  it("leaves out the outage of a component that was removed", () => {
    const before = tested({ outages: [{ id: "db", from: 0, until: 60 }] });
    expect(said(tested({ nodes: nodes.slice(0, 2), edges: [edges[0]] }), before)).toEqual(["Postgres: removed"]);
  });
});
