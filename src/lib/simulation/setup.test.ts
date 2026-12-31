import { expect, it } from "vitest";
import { resolveGraph, type NodeOverrides, type PresetKey } from "./presets";
import { setupOf } from "./setup";

const setup = (preset: PresetKey, overrides?: NodeOverrides) =>
  setupOf(
    resolveGraph({ nodes: [{ id: "a", preset, overrides }], edges: [] }).nodes[0],
  );

it("says what each kind of component is set to", () => {
  expect(setup("client", { rps: 2500 })).toBe("Sends 2.5K/s");
  expect(setup("compute", { capacity: 300 })).toBe("Up to 300/s");
  expect(setup("compute", { capacity: 300, instances: 2 })).toBe("2 × 300/s");
  expect(setup("cache", { hitRatio: 0.8, capacity: 5000 })).toBe(
    "Up to 5K/s · 80% cached",
  );
  expect(setup("external", { latencyMs: 200 })).toBe("200ms per request");
});
