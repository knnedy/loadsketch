import { describe, expect, it } from "vitest";
import { sample, SPIKE } from "@/lib/topology/sample";
import { fromTopology } from "./from-topology";
import { groupNow } from "./group";
import { resolveGraph } from "./presets";
import { recordRun } from "./recording";

const graph = resolveGraph(fromTopology(sample.nodes, sample.edges));
const DB = "postgresql-5";
const run = recordRun(graph, SPIKE, [{ id: DB, from: 200, until: 240 }]);
const everything = graph.nodes;
const behind = everything.filter((node) => node.role !== "source");
const crossing = graph.edges
  .filter((edge) => !behind.some((node) => node.id === edge.source))
  .map((edge) => edge.id);

describe("a group at one moment", () => {
  it("adds up what crosses into it", () => {
    const frame = run.frames[10];
    const { inflow, sent } = groupNow(frame, behind, crossing);
    expect(inflow).toBeCloseTo(frame.totals.generated);
    expect(sent).toBe(0);
  });

  it("counts traffic that starts inside it as sent", () => {
    const frame = run.frames[10];
    const { inflow, sent } = groupNow(frame, everything, []);
    expect(inflow).toBe(0);
    expect(sent).toBeCloseTo(frame.totals.generated);
  });

  it("names the busiest component while all is well", () => {
    const frame = run.frames[10];
    const { worst, busiest } = groupNow(frame, behind, crossing);
    const most = Math.max(...behind.map(({ id }) => frame.nodes[id].utilization));
    expect(worst).toBeNull();
    expect(frame.nodes[busiest!].utilization).toBe(most);
  });

  it("names the one that is down before any other", () => {
    expect(groupNow(run.frames[210], behind, crossing)).toMatchObject({ worst: "hot", busiest: DB });
  });

  it("has nothing to name when it is empty", () => {
    expect(groupNow(run.frames[10], [], [])).toEqual({ inflow: 0, sent: 0, worst: null, down: false, busiest: null });
  });
});
