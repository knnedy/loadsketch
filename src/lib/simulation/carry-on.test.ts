import { describe, expect, it } from "vitest";
import { searchCarryOn, slowCallIn } from "./carry-on";
import type { LoadProfile } from "./load-profile";
import { resolveGraph, type NodeInput } from "./presets";
import { finish, recordRun } from "./recording";

const STEADY: LoadProfile = { kind: "constant" };
const node = (id: string, preset: NodeInput["preset"], overrides: NodeInput["overrides"]): NodeInput => ({ id, preset, overrides });
const design = (slow: object, api: object = {}, mode: "sync" | "async" = "sync", retries = 0) =>
  resolveGraph({
    nodes: [node("client", "client", { rps: 50 }), node("api", "compute", { capacity: 500, latencyMs: 20, ...api }), node("pay", "external", { capacity: 1000, latencyMs: 400, ...slow })],
    edges: [
      { id: "in", source: "client", target: "api", mode: "sync" },
      { id: "out", source: "api", target: "pay", mode, retries },
    ],
  });
const tried = (graph: ReturnType<typeof design>) => finish(searchCarryOn(recordRun(graph, STEADY), STEADY));

describe("a slow call nobody has to wait for", () => {
  it("is found, with what the engine sees without the wait", () => {
    const found = tried(design({}))!;
    expect(found).toMatchObject({ link: "out", from: "api", to: "pay" });
    const without = recordRun(design({}, {}, "async"), STEADY);
    expect(found.after).toBeCloseTo(without.summary!.latency!.p99, 6);
    expect(found.after).toBeLessThan(found.before / 3);
  });

  it("isn't one that is quick, that waits for a turn or that nobody waits for already", () => {
    expect(slowCallIn(recordRun(design({ latencyMs: 60 }), STEADY))).toBeNull();
    expect(slowCallIn(recordRun(design({ latencyMs: 10, capacity: 49, buffer: 500 }), STEADY))).toBeNull();
    expect(slowCallIn(recordRun(design({}, {}, "async"), STEADY))).toBeNull();
  });

  it("isn't what the client asks for itself", () => {
    expect(slowCallIn(recordRun(design({ latencyMs: 20 }, { latencyMs: 500 }), STEADY))).toBeNull();
  });

  it("isn't offered when it would lose anything", () => {
    // Nobody tries again after a hand-off, so what fails then is gone.
    const flaky = design({ failRate: 0.05 }, {}, "sync", 3);
    expect(slowCallIn(recordRun(flaky, STEADY))).toMatchObject({ to: "pay" });
    expect(tried(flaky)).toBeNull();
    // Without retries it is lost either way.
    expect(tried(design({ failRate: 0.05 }))).not.toBeNull();
  });

  it("isn't offered when the rest is about as slow", () => {
    const steps = ["a", "b", "c", "d"].map((id) => node(id, "compute", { capacity: 1000, latencyMs: 100 }));
    const chain = ["client", "a", "b", "c", "d", "pay"];
    const graph = resolveGraph({
      nodes: [node("client", "client", { rps: 50 }), ...steps, node("pay", "external", { capacity: 1000, latencyMs: 110 })],
      edges: chain.slice(1).map((target, i) => ({ id: target, source: chain[i], target, mode: "sync" as const })),
    });
    expect(slowCallIn(recordRun(graph, STEADY))).toMatchObject({ to: "pay" });
    expect(tried(graph)).toBeNull();
  });
});
