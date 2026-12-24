import { describe, expect, it } from "vitest";
import { summarizeRun } from "@/lib/simulation/summary";
import { recordRun } from "./scene";

const run = (capacity: number) => {
  const { graph, frames } = recordRun(
    { db: { capacity } },
    { kind: "spike", startS: 60, durationS: 120, factor: 3 },
    300,
  );
  return summarizeRun(frames, graph)!;
};

describe("the preview scene", () => {
  it("breaks at PostgreSQL during the spike", () => {
    expect(run(300).bottleneck?.id).toBe("db");
    expect(run(300).firstFailureAt).toBeGreaterThan(60);
  });

  it("holds once PostgreSQL has room for the spike", () => {
    expect(run(500).successRate).toBe(1);
  });
});
