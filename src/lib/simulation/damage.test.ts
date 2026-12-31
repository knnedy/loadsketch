import { describe, expect, it } from "vitest";
import { damageFrom, failingShare, isHurt } from "./damage";
import { resolveGraph } from "./presets";
import { recordRun } from "./recording";

// The clients call an API, which calls a database that is too small, and hands
// work to a queue without waiting.
const graph = resolveGraph({
  nodes: [
    { id: "people", preset: "client", overrides: { rps: 100 } },
    { id: "api", preset: "compute", overrides: { capacity: 1000 } },
    { id: "db", preset: "database", overrides: { capacity: 60, buffer: 0 } },
    { id: "queue", preset: "queue" },
  ],
  edges: [
    { id: "people-api", source: "people", target: "api", mode: "sync" },
    { id: "api-db", source: "api", target: "db", mode: "sync" },
    { id: "api-queue", source: "api", target: "queue", mode: "async" },
  ],
});
const frame = recordRun(graph, { kind: "constant" }, []).frames[59];

describe("what a failure does to the rest", () => {
  it("goes back along the calls that fail, and nowhere else", () => {
    expect([...damageFrom(["db"], graph, frame)]).toEqual([
      ["db", 0],
      ["api-db", 1],
      ["api", 2],
      ["people-api", 3],
      ["people", 4],
    ]);
  });

  it("stays where it is without a run", () => {
    expect([...damageFrom(["db"], graph, undefined)]).toEqual([["db", 0]]);
  });

  it("reaches the people waiting, and says how many get no answer", () => {
    expect(isHurt(frame.nodes.api)).toBe(true);
    expect(isHurt(frame.nodes.queue)).toBe(false);
    expect(failingShare(frame.nodes.people)).toBe("40% fail");
    expect(failingShare(frame.nodes.queue)).toBe("");
  });
});
