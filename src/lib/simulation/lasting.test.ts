import { describe, expect, it } from "vitest";
import { lastingIn } from "./lasting";
import type { LoadProfile } from "./load-profile";
import { resolveGraph } from "./presets";
import { recordRun } from "./recording";
import type { Outage } from "./run-settings";

const names: Record<string, string> = { client: "Visitors", api: "API", db: "Orders" };
const STEADY: LoadProfile = { kind: "constant" };
const SPIKE: LoadProfile = { kind: "spike", startS: 60, durationS: 60, factor: 3 };

// The database could do twice the usual traffic, and nobody waits longer than a second.
const design = (retries: number, db = {}) =>
  resolveGraph({
    nodes: [
      { id: "client", preset: "client", overrides: { rps: 150 } },
      { id: "api", preset: "compute", overrides: { capacity: 5000, latencyMs: 10 } },
      { id: "db", preset: "database", overrides: { capacity: 300, latencyMs: 10, buffer: 1000, ...db } },
    ],
    edges: [
      { id: "in", source: "client", target: "api", mode: "sync", retries, timeoutMs: 1000 },
      { id: "on", source: "api", target: "db", mode: "sync", retries, timeoutMs: 1000 },
    ],
  });
const lasting = (graph: ReturnType<typeof design>, load: LoadProfile, outages: Outage[] = []) =>
  lastingIn(recordRun(graph, load, outages), (id) => names[id]);

describe("trouble that outlives its cause", () => {
  it("says so after a spike, with what the component gets, can take and got before", () => {
    expect(lasting(design(3), SPIKE)).toEqual({
      id: "db",
      second: 150,
      title: "Orders doesn't recover after the spike",
      because: "Failed requests keep being tried again.",
      why: expect.stringMatching(/^Failed requests keep being tried again\. It still gets [\d.]+K\/s and can handle 300\/s\. Before the spike it got 150\/s\.$/),
      links: ["on", "in"],
    });
  });

  it("names what it was that passed", () => {
    const title = (outage: Partial<Outage>) => lasting(design(3), STEADY, [{ id: "db", from: 60, until: 120, ...outage }])?.title;
    expect(title({ slow: 20 })).toBe("Orders doesn't recover after the slowdown");
    expect(title({})).toBe("Orders doesn't recover after the outage");
  });

  it("is quiet when everything recovers", () => {
    expect(lasting(design(0), SPIKE)).toBeNull();
    expect(lasting(design(3), STEADY)).toBeNull();
  });

  it("is quiet when it could never keep up", () => {
    expect(lasting(design(3, { capacity: 100 }), SPIKE)).toBeNull();
  });

  it("is quiet when the traffic never goes back, or only just did", () => {
    expect(lasting(design(3), { kind: "step", startS: 60, factor: 3 })).toBeNull();
    expect(lasting(design(3), { ...SPIKE, startS: 220, durationS: 60 } as LoadProfile)).toBeNull();
    expect(lastingIn({ graph: design(3), frames: [] }, String)).toBeNull();
  });
});
