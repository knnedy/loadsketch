import { expect, it } from "vitest";
import { checkGoal } from "../goal";
import { resolveGraph, type GraphInput } from "../presets";
import { recordRun } from "../recording";
import { SECONDS } from "../run-settings";
import { simulateRequests } from "./discrete-event";

// Designs nobody picked, most of them close to full or past it. The margins in
// goal.ts were chosen on others like these.
const DESIGNS = 14;

it("is right about goals for designs made at random", { timeout: 60_000 }, () => {
  let state = 20_261;
  const random = () => (state = (state * 48_271) % 2_147_483_647) / 2_147_483_647;
  const pick = <T,>(from: T[]) => from[Math.floor(random() * from.length)];
  let tried = 0;
  let close = 0;
  for (let design = 0; design < DESIGNS; design++) {
    const rps = pick([40, 80, 150]);
    const part = (id: string, preset: string, extra: object = {}) => ({
      id,
      preset,
      overrides: {
        capacity: rps * pick([0.8, 1.05, 1.2, 1.5, 2, 4]),
        latencyMs: pick([5, 20, 60, 150]),
        buffer: pick([20, 100, 500]),
        ...extra,
      },
    });
    const calls = pick([{}, {}, { retries: 2 }, { timeoutMs: 1000 }, { timeoutMs: 1000, retries: 1 }]);
    const cached = random() < 0.4;
    const input = {
      nodes: [
        { id: "client", preset: "client", overrides: { rps, reading: 0.8 } },
        part("api", "compute", { atOnce: pick([0, 100, 400]) }),
        part("db", "database"),
        ...(cached ? [{ id: "cache", preset: "cache", overrides: { hitRatio: pick([0.5, 0.8, 0.95]), items: 4000 } }] : []),
      ],
      edges: [
        { id: "a", source: "client", target: "api", mode: "sync" },
        ...(cached ? [{ id: "b", source: "api", target: "cache", mode: "sync" }] : []),
        { id: "c", source: cached ? "cache" : "api", target: "db", mode: "sync", ...calls },
      ],
    } as GraphInput;
    const graph = resolveGraph(input);
    const outages = random() < 0.4 ? [{ id: pick(["api", "db"]), from: 60, until: 120, slow: pick([2, 4]) }] : [];
    const { frames } = recordRun(graph, { kind: "constant" }, outages);
    const runs = [1, 2].map((seed) => simulateRequests(graph, { seconds: SECONDS, seed, outages }));
    for (const ms of [50, 100, 200, 300, 500, 1000, 2000, 5000]) {
      const inTime =
        runs.reduce((sum, { took, generated }) => sum + took.filter((time) => time <= ms).length / generated, 0) / 2;
      for (const percent of [80, 90, 95, 99, 99.5, 99.9]) {
        const { verdict } = checkGoal(frames, graph, { percent, ms })!;
        tried += 1;
        if (verdict === "close") close += 1;
        else {
          const says = `${percent}% within ${ms} ms, really ${inTime}: ${JSON.stringify({ input, outages })}`;
          expect(verdict, says).toBe(inTime >= percent / 100 ? "met" : "missed");
        }
      }
    }
  }
  expect(close / tried).toBeLessThan(0.3);
});
