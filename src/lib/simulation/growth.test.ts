import { describe, expect, it } from "vitest";
import { captionAt, growthOf } from "./growth";
import type { LoadProfile } from "./load-profile";
import { resolveGraph, type NodeOverrides } from "./presets";
import { recordRun } from "./recording";

const SPIKE: LoadProfile = { kind: "spike", startS: 60, durationS: 120, factor: 3 };
const RAMP: LoadProfile = { kind: "ramp", startS: 30, durationS: 240, from: 1, to: 3 };

function play(load: LoadProfile, overrides: NodeOverrides = {}) {
  const graph = resolveGraph({
    nodes: [
      { id: "client", preset: "client", overrides: { rps: 200 } },
      {
        id: "api",
        preset: "compute",
        overrides: { capacity: 100, instances: 3, latencyMs: 50, buffer: 511, maxInstances: 10, startupS: 15, ...overrides },
      },
    ],
    edges: [{ id: "e", source: "client", target: "api", mode: "sync" }],
  });
  const { frames } = recordRun(graph, load);
  return {
    copies: (second: number) => frames[second - 1].nodes.api.copies!,
    steps: growthOf(graph, frames)?.steps,
    says: (second: number) => captionAt(graph.nodes[1], "api", frames, second),
  };
}

describe("how a component added copies", () => {
  it("tells a spike as a problem, a reaction and a recovery, in order", () => {
    const { steps, copies } = play(SPIKE);
    expect(steps!.map(({ tone }) => tone).slice(0, 3)).toEqual(["hot", "plain", "ok"]);
    expect(steps![0].text).toBe("600/s arrive, but 3 copies handle 300/s. Requests are lost.");
    expect(steps![1].text).toBe("It notices and adds 2 more copies. They need 15 seconds to start.");
    expect(steps!.at(-1)!.text).toBe("It is quiet again, so it goes back to 3 copies.");
    const seconds = steps!.map(({ second }) => second);
    expect(seconds).toEqual([...new Set(seconds)].sort((a, b) => a - b));
    expect(copies(steps!.at(-1)!.second)).toBe(3);
    expect(copies(steps!.at(-1)!.second - 1)).toBeGreaterThan(3);
  });

  it("does not speak of losses when it grew in time", () => {
    const { steps } = play(RAMP, { targetBusy: 0.5 });
    expect(steps![0].text).toMatch(/^It is getting busy, so it adds/);
    expect(steps!.some(({ tone }) => tone === "hot")).toBe(false);
  });

  it("says when the most it may have is not enough", () => {
    const { steps, says } = play({ ...SPIKE, factor: 5 } as LoadProfile, { maxInstances: 5 });
    expect(steps!.some(({ text }) => text === "5 copies are running, the most it may have. Still not enough.")).toBe(true);
    expect(says(150)!.text).toBe("Too busy, and 5 is the most it may have");
  });

  it("says nothing about a fixed number, or one that never had to grow", () => {
    expect(play(SPIKE, { maxInstances: 0 }).steps).toBeUndefined();
    expect(play({ kind: "constant" }).steps).toBeUndefined();
    expect(play({ kind: "constant" }).says(100)).toBeNull();
  });

  it("counts down beside the component, then says what came of it", () => {
    const { says, copies } = play(SPIKE);
    expect(says(50)).toBeNull();
    expect(says(70)).toMatchObject({ tone: "hot", text: "Too busy. It hasn't noticed yet", copies: 3, starting: 0 });
    expect(says(80)).toMatchObject({ text: "Too busy. Starting 2 more, ready in 11 s", copies: 3, starting: 2 });
    expect(copies(90)).toBe(3);
    expect(copies(91)).toBe(5);
  });
});
