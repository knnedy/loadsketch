import { describe, expect, it } from "vitest";
import { findingsOf } from "./findings";
import { resolveGraph } from "./presets";
import { glanceOf } from "./glance";
import { readingOf, recordRun } from "./recording";
import { sentBy } from "./traffic";

const design = (links: [string, string][], rps = 100) =>
  resolveGraph({
    nodes: [
      { id: "client", preset: "client", overrides: { rps } },
      { id: "idle", preset: "client", overrides: { rps: 900 } },
      { id: "api", preset: "compute", overrides: { capacity: 50, buffer: 0 } },
      { id: "db", preset: "database" },
    ],
    edges: links.map(([source, target]) => ({ id: `${source}-${target}`, source, target, mode: "sync" })),
  });
const names = new Map([["db", "PostgreSQL"], ["api", "API server"]]);
const play = (links: [string, string][], rps?: number) => recordRun(design(links, rps), { kind: "constant" });

describe("what a run says nothing about", () => {
  it("isn't a run when no traffic gets anywhere", () => {
    expect(play([]).summary).toBeNull();
    expect(play([["api", "db"]]).summary).toBeNull();
  });

  it("doesn't count a client that isn't linked as answered", () => {
    const { summary, frames } = play([["client", "api"]]);
    expect(summary!.successRate).toBeCloseTo(0.5, 2);
    expect(summary!.generated).toBeCloseTo(100 * 300, 0);
    expect(frames[9].nodes.idle.offered).toBe(0);
    expect(sentBy(design([["client", "api"]]))).toBe(100);
  });

  it("names what no traffic gets to", () => {
    const { calm } = findingsOf(play([["client", "api"]], 10), names);
    expect(calm).toEqual({
      title: "Everything keeps up",
      why: "No traffic gets to PostgreSQL, so it isn't tested.",
    });
    expect(findingsOf(play([["client", "api"], ["api", "db"]], 10), names).calm.why).toBe("Every request was answered.");
  });

  it("shows no load where there is no traffic", () => {
    const { graph, frames } = play([["client", "api"]], 10);
    const db = graph.nodes[3];
    expect(readingOf(db, frames[9].nodes.db)).toEqual({ health: "idle", value: "No traffic", detail: "" });
    expect(glanceOf(db, frames[9].nodes.db)).toMatchObject({ value: "0/s", unit: "arriving" });
  });

  it("counts whole requests", () => {
    const { graph, frames } = play([["client", "api"]], 133.4);
    expect(readingOf(graph.nodes[2], frames[9].nodes.api).detail).toBe("133/s");
  });

  it("doesn't call it fine when nothing is sent", () => {
    expect(findingsOf(play([["client", "api"]], 0), names).calm.title).toBe("No traffic is sent");
  });
});
