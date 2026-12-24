import { describe, expect, it } from "vitest";
import {
  findCapacity,
  healthOf,
  inputOf,
  readingOf,
  recordRun,
  sceneLinks,
  sceneParts,
  spikeOf,
  verdictOf,
  type PartNode,
} from "./scene";

const nodes = sceneParts.map(
  ({ id, part }): PartNode => ({
    id,
    type: "part",
    position: { x: 0, y: 0 },
    data: part,
  }),
);
const input = inputOf(nodes, sceneLinks);
const labels = new Map(nodes.map((node) => [node.id, node.data.label]));
const run = recordRun(input, spikeOf(3));
const at = (second: number, id: string) => run.frames[second - 1].nodes[id];

const withCapacity = (id: string, capacity: number) => ({
  ...input,
  parts: input.parts.map((p) =>
    p.id === id ? { ...p, config: { ...p.config, capacity } } : p,
  ),
});

describe("the preview scene", () => {
  it("is calm before the spike", () => {
    const health = Object.values(run.frames[29].nodes).map(healthOf);
    expect(new Set(health)).toEqual(new Set(["fine"]));
  });

  it("shows losing, waiting, busy and fine components at the same time", () => {
    const value = (id: string) => {
      const { preset } = input.parts.find((p) => p.id === id)!;
      return readingOf(preset, at(100, id));
    };
    expect(value("db").health).toBe("hot");
    expect(value("db").value).toMatch(/^Losing /);
    expect(value("orders").value).toMatch(/ waiting$/);
    expect(value("api").health).toBe("warm");
    expect(value("redis").health).toBe("fine");
  });

  it("names what breaks first and when", () => {
    const verdict = verdictOf(run, labels);
    expect(verdict.text).toMatch(/^PostgreSQL runs out of room at 1:0\d$/);
    expect(at(verdict.at!.second, "db").dropped).toBeGreaterThan(0);
    expect(at(verdict.at!.second - 2, "db").dropped).toBe(0);
  });

  it("finds a capacity that fixes it", () => {
    const capacity = findCapacity("db", input, spikeOf(3))!;
    const fixed = recordRun(withCapacity("db", capacity), spikeOf(3));
    expect(verdictOf(fixed, labels).tone).toBe("good");
    const less = recordRun(withCapacity("db", capacity * 0.8), spikeOf(3));
    expect(verdictOf(less, labels).tone).toBe("bad");
  });

  it("explains a diagram that can't run", () => {
    const empty = recordRun({ parts: [], links: [] }, spikeOf(3));
    expect(verdictOf(empty, labels)).toMatchObject({ tone: "none", at: null });
  });
});
