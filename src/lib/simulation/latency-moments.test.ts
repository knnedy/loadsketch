import { describe, expect, it } from "vitest";
import { orderGraph } from "./graph";
import { resolveGraph, type EdgeInput, type GraphInput } from "./presets";
import { createState, step } from "./step";
import type { Frame } from "./types";

const near = (actual: number, expected: number) =>
  expect(actual).toBeCloseTo(expected, 6);

function run(input: GraphInput, ticks: number, down: string[] = []): Frame {
  const graph = resolveGraph(input);
  const ordered = orderGraph(graph);
  if (!ordered.ok) throw new Error(ordered.error);

  let state = createState();
  let frame: Frame | null = null;
  for (let i = 0; i < ticks; i++) {
    const result = step(graph, ordered.order, state, 1, new Set(down));
    state = result.state;
    frame = result.frame;
  }
  if (!frame) throw new Error("No ticks were run.");
  return frame;
}

function edge(
  source: string,
  target: string,
  extra: Partial<EdgeInput> = {},
): EdgeInput {
  return { id: `${source}-${target}`, source, target, mode: "sync", ...extra };
}

describe("latency moments", () => {
  it("keeps the mean and adds the variance of a chain (S1)", () => {
    const frame = run(
      {
        nodes: [
          { id: "client", preset: "client", overrides: { rps: 80 } },
          {
            id: "api",
            preset: "compute",
            overrides: { capacity: 100, latencyMs: 20 },
          },
          {
            id: "db",
            preset: "database",
            overrides: { capacity: 200, latencyMs: 5 },
          },
        ],
        edges: [edge("client", "api"), edge("api", "db")],
      },
      20,
    );
    const dbMean = 5 / 0.6;
    const apiMean = 20;

    near(frame.nodes.db.latencyMs, 8.333333333);
    near(frame.nodes.db.latencyVariance, dbMean ** 2);
    near(frame.nodes.api.latencyMs, 28.333333333);
    near(frame.nodes.api.latencyVariance, apiMean ** 2 + dbMean ** 2);
    near(frame.nodes.client.latencyMs, 28.333333333);
    near(frame.nodes.client.latencyVariance, apiMean ** 2 + dbMean ** 2);
  });

  it("thins the downstream latency by the cache miss ratio", () => {
    const frame = run(
      {
        nodes: [
          { id: "client", preset: "client", overrides: { rps: 1000 } },
          {
            id: "cache",
            preset: "cache",
            overrides: { capacity: 5000, hitRatio: 0.8, latencyMs: 10 },
          },
          {
            id: "api",
            preset: "compute",
            overrides: { capacity: 1000, latencyMs: 20 },
          },
        ],
        edges: [edge("client", "cache"), edge("cache", "api")],
      },
      20,
    );
    // Neither has a buffer, so load adds no wait to either.
    const cache = 10;
    const api = 20;
    const miss = 0.2;

    near(frame.nodes.api.latencyMs, api);
    near(frame.nodes.cache.latencyMs, cache + miss * api);
    near(
      frame.nodes.cache.latencyVariance,
      cache ** 2 + miss * api ** 2 + miss * (1 - miss) * api ** 2,
    );
  });

  it("mixes the paths of a split by weight", () => {
    const frame = run(
      {
        nodes: [
          { id: "client", preset: "client", overrides: { rps: 300 } },
          { id: "lb", preset: "loadBalancer" },
          {
            id: "a",
            preset: "compute",
            overrides: { capacity: 1000, latencyMs: 20 },
          },
          {
            id: "b",
            preset: "compute",
            overrides: { capacity: 500, latencyMs: 30 },
          },
        ],
        edges: [edge("client", "lb"), edge("lb", "a"), edge("lb", "b")],
      },
      20,
    );
    const a = 20;
    const b = 30;
    const lb = 1;
    const mean = (a + b) / 2;
    const variance = a * a + b * b - mean * mean;

    near(frame.nodes.lb.latencyMs, lb + mean);
    near(frame.nodes.lb.latencyVariance, lb * lb + variance);
  });

  it("adds nothing for an async call", () => {
    const frame = run(
      {
        nodes: [
          { id: "client", preset: "client", overrides: { rps: 100 } },
          {
            id: "api",
            preset: "compute",
            overrides: { capacity: 200, latencyMs: 20 },
          },
          {
            id: "worker",
            preset: "compute",
            overrides: { capacity: 1000, latencyMs: 500 },
          },
        ],
        edges: [
          edge("client", "api"),
          edge("api", "worker", { mode: "async" }),
        ],
      },
      20,
    );

    near(frame.nodes.api.latencyMs, 20);
    near(frame.nodes.api.latencyVariance, 400);
    near(frame.nodes.client.latencyMs, 20);
  });

  it("adds a fixed wait to the mean and none to the variance", () => {
    // 80 req/s into 40 req/s with a line: after ten ticks the database
    // holds 40 requests, which is 1 s of waiting.
    const frame = run(
      {
        nodes: [
          { id: "client", preset: "client", overrides: { rps: 80 } },
          {
            id: "db",
            preset: "database",
            overrides: { capacity: 40, buffer: 200, latencyMs: 5 },
          },
        ],
        edges: [edge("client", "db")],
      },
      10,
    );
    const service = 5;

    near(frame.nodes.db.latencyMs, service + 1000);
    near(frame.nodes.db.latencyVariance, service * service);
    near(frame.nodes.client.latencyMs, service + 1000);
  });

  it("has no latency and no variance for a killed node", () => {
    const frame = run(
      {
        nodes: [
          { id: "client", preset: "client", overrides: { rps: 80 } },
          { id: "db", preset: "database" },
        ],
        edges: [edge("client", "db")],
      },
      20,
      ["db"],
    );

    near(frame.nodes.db.latencyMs, 0);
    near(frame.nodes.db.latencyVariance, 0);
    near(frame.nodes.client.latencyMs, 0);
    near(frame.nodes.client.latencyVariance, 0);
  });

  it("reports no variance for a client", () => {
    const frame = run(
      {
        nodes: [{ id: "client", preset: "client", overrides: { rps: 80 } }],
        edges: [],
      },
      5,
    );

    near(frame.nodes.client.latencyMs, 0);
    near(frame.nodes.client.latencyVariance, 0);
  });
});
