import { expect, it } from "vitest";
import { glanceOf } from "./glance";
import { resolveGraph, type NodeOverrides, type PresetKey } from "./presets";
import { recordRun } from "./recording";
import type { LoadProfile } from "./load-profile";

const graphOf = (preset: PresetKey, overrides?: NodeOverrides, rps = 500) =>
  resolveGraph({
    nodes: [
      { id: "from", preset: "client", overrides: { rps } },
      { id: "a", preset, overrides },
    ],
    edges: [{ id: "e", source: "from", target: "a", mode: "sync" }],
  });

const plan = (preset: PresetKey, overrides?: NodeOverrides) => {
  const { value, unit } = glanceOf(graphOf(preset, overrides).nodes[1]);
  return `${value} ${unit}`;
};

const steady: LoadProfile = { kind: "constant" };
const running = (overrides: NodeOverrides, down = false) => {
  const graph = graphOf("compute", overrides);
  const run = recordRun(graph, steady, down ? [{ id: "a", from: 1, until: 100 }] : []);
  return glanceOf(graph.nodes[1], run.frames[59].nodes.a);
};

it("says what a component can take before a run", () => {
  expect(plan("client", { rps: 2500 })).toBe("2.5K/s sent");
  expect(plan("compute", { capacity: 300, instances: 2 })).toBe("600/s at most");
  expect(plan("external", { latencyMs: 200 })).toBe("200ms each");
});

it("counts the copies it may add, and a rate limit below them", () => {
  expect(plan("compute", { capacity: 300, instances: 1, maxInstances: 4 })).toBe("1.2K/s at most");
  expect(plan("compute", { capacity: 300, instances: 4, rateLimit: 500 })).toBe("500/s at most");
});

it("says how busy it is, and then what it loses", () => {
  expect(running({ capacity: 1000 })).toEqual({ health: "fine", value: "50%", unit: "busy" });
  expect(running({ capacity: 300, buffer: 0 })).toEqual({ health: "hot", value: "200/s", unit: "lost" });
  expect(running({ capacity: 300, buffer: 1e6 })).toMatchObject({ health: "warm", unit: "waiting" });
  expect(running({ capacity: 1000 }, true)).toEqual({ health: "hot", value: "Down", unit: "" });
});
