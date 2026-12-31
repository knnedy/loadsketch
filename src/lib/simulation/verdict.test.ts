import { expect, it } from "vitest";
import { findingsOf } from "./findings";
import type { LoadProfile } from "./load-profile";
import { resolveGraph } from "./presets";
import { findSize, recordRun } from "./recording";
import type { Outage } from "./run-settings";

const STEADY: LoadProfile = { kind: "constant" };
const SPIKE: LoadProfile = { kind: "spike", startS: 60, durationS: 60, factor: 3 };
const names = new Map([["client", "Visitors"], ["queue", "Jobs"], ["worker", "Worker"], ["db", "Orders"]]);

const design = (rps: number, worker: Record<string, number>, db: Record<string, number> = {}) =>
  resolveGraph({
    nodes: [
      { id: "client", preset: "client", overrides: { rps } },
      { id: "queue", preset: "queue", overrides: { capacity: 10_000, buffer: 1_000_000 } },
      { id: "worker", preset: "compute", overrides: { capacity: 100, latencyMs: 10, ...worker } },
      { id: "db", preset: "database", overrides: { capacity: 5000, latencyMs: 5, ...db } },
    ],
    edges: [
      { id: "in", source: "client", target: "queue", mode: "async" },
      { id: "read", source: "queue", target: "worker", mode: "async" },
      { id: "write", source: "worker", target: "db", mode: "sync" },
    ],
  });
const play = (graph: ReturnType<typeof design>, load: LoadProfile = STEADY, outages: Outage[] = []) =>
  findingsOf(recordRun(graph, load, outages), names);

it("says that a line keeps growing, although nothing is lost", () => {
  const graph = design(150, {});
  const { problem, lost } = play(graph);
  expect(lost).toBe(0);
  expect(problem).toMatchObject({ id: "queue", cause: "behind", covered: true, title: "Jobs falls behind from 0:01" });
  expect(problem!.why).toBe(
    "It gets up to 150/s, but Worker only takes 100/s. 15K messages are still waiting at the end, and the line keeps growing.",
  );
  const copies = findSize("instances", "worker", graph, STEADY, [], "queue")!;
  expect(copies).toBeGreaterThanOrEqual(2);
  expect(play(design(150, { instances: copies })).problem).toBeNull();
});

it("says how long a line that gets shorter still takes", () => {
  const { problem } = play(design(70, {}), SPIKE);
  expect(problem!.why).toMatch(/At this pace they are gone about a minute later\.$/);
});

it("says when a line was gone, and nothing more is wrong", () => {
  const { problem, calm } = play(design(40, {}), SPIKE);
  expect(problem).toBeNull();
  expect(calm.title).toBe("Everything keeps up");
  expect(calm.why).toMatch(/^Up to 1\.2K waited in Jobs, gone by 2:\d\d\.$/);
});

it("doesn't mention a line when there is none", () => {
  expect(play(design(50, {})).calm).toEqual({ title: "Everything keeps up", why: "Every request was answered." });
});

it("blames what the worker waits for, when that is full", () => {
  const { problem } = play(design(150, { capacity: 5000, atOnce: 50 }, { capacity: 100, buffer: 1000 }));
  expect(problem!.why).toMatch(/^It gets up to 150\/s, but Worker only takes 100\/s, because Orders can't do more\./);
  expect(problem!.fix).toEqual({ kind: "grow", id: "db" });
});

it("doesn't call it falling behind while a line from an outage gets shorter", () => {
  const { problem, calm } = play(design(80, {}), STEADY, [{ id: "worker", from: 100, until: 200 }]);
  expect(problem).toBeNull();
  expect(calm.title).toBe("Nothing is lost while Worker is down");
  expect(calm.why).toMatch(/messages are still waiting at the end\. At this pace they are gone about \d minutes later\.$/);
});
