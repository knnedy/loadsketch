import { describe, expect, it } from "vitest";
import { RETRY_LIMIT, searchFewerRetries } from "./fewer-retries";
import { lastingIn } from "./lasting";
import type { LoadProfile } from "./load-profile";
import { resolveGraph, type EdgeInput } from "./presets";
import { finish, recordRun } from "./recording";

const STEADY: LoadProfile = { kind: "constant" };
const SPIKE: LoadProfile = { kind: "spike", startS: 60, durationS: 60, factor: 3 };
const shop = (rps = 150, edge: Partial<EdgeInput> = {}) =>
  resolveGraph({
    nodes: [
      { id: "client", preset: "client", overrides: { rps } },
      { id: "api", preset: "compute", overrides: { capacity: 5000, latencyMs: 5 } },
      { id: "db", preset: "database", overrides: { capacity: 300, latencyMs: 10, buffer: 1000 } },
    ],
    edges: [
      { id: "in", source: "client", target: "api", mode: "sync" },
      { id: "on", source: "api", target: "db", mode: "sync", retries: 3, timeoutMs: 1000, ...edge },
    ],
  });
const search = (graph: ReturnType<typeof shop>, links = ["on"], load: LoadProfile = SPIKE) =>
  finish(searchFewerRetries({ id: "db", links }, graph, load));

describe("fewer retries", () => {
  it("finds that a limit is enough, and when the database is well again", () => {
    const graph = shop();
    expect(lastingIn(recordRun(graph, SPIKE), String)).toMatchObject({ id: "db", links: ["on"] });
    const [limit, stop] = search(graph);
    expect(limit).toMatchObject({ kind: "limit", links: ["on"] });
    expect(stop).toMatchObject({ kind: "stop", links: ["on"] });
    for (const { over } of [limit, stop] as { over: number }[]) {
      expect(over).toBeGreaterThan(120);
      expect(over).toBeLessThan(180);
    }
  });

  it("is right about it in a run of its own", () => {
    const run = recordRun(shop(150, { retryLimit: RETRY_LIMIT }), SPIKE);
    expect(lastingIn(run, String)).toBeNull();
    expect(run.frames.at(-1)!.totals.goodput).toBeCloseTo(150, 5);
  });

  it("says no when there is too much traffic without them too", () => {
    expect(search(shop(400), ["on"], STEADY).map((remedy) => "over" in remedy && remedy.over)).toEqual([null, null]);
  });

  it("says so when it is never overloaded then", () => {
    expect(search(shop(50, { retries: 1 }), ["on"], STEADY)).toEqual([
      { kind: "limit", links: ["on"], over: 0 },
      { kind: "stop", links: ["on"], over: 0 },
    ]);
  });

  it("leaves a link alone that is limited as much already", () => {
    expect(search(shop(150, { retryLimit: 0.05 })).map(({ kind }) => kind)).toEqual(["stop"]);
  });
});
