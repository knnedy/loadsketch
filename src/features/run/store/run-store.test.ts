import { beforeEach, describe, expect, it } from "vitest";
import { fromTopology } from "@/lib/simulation/from-topology";
import { resolveGraph } from "@/lib/simulation/presets";
import { recordRun } from "@/lib/simulation/recording";
import { SECONDS } from "@/lib/simulation/run-settings";
import { isPart } from "@/lib/topology/kinds";
import { analyzeReadiness } from "@/lib/topology/readiness";
import { sample, SPIKE } from "@/lib/topology/sample";
import type { AppNode } from "@/lib/topology/types";
import {
  createRunStore,
  settingsOf,
  type RunStore,
  type Subject,
} from "./run-store";

const DB = "postgresql-5";

function subjectOf(nodes: AppNode[] = sample.nodes): Subject {
  const input = fromTopology(nodes, sample.edges);
  return {
    input: JSON.stringify(input),
    graph: resolveGraph(input),
    names: new Map(nodes.filter(isPart).map((n) => [n.id, n.data.label])),
    readiness: analyzeReadiness(nodes, sample.edges),
  };
}

let store: RunStore;
beforeEach(() => {
  store = createRunStore({ profile: SPIKE, outages: [] });
  store.getState().setSubject(subjectOf());
});

describe("outages", () => {
  it("start at the second on screen and last a minute", () => {
    store.getState().seek(100);
    store.getState().takeDown(DB);
    expect(store.getState().outages).toEqual([{ id: DB, from: 99, until: 159 }]);
  });

  it("fit in the run when they start near its end", () => {
    store.getState().seek(SECONDS);
    store.getState().takeDown(DB);
    expect(store.getState().outages[0].until).toBe(SECONDS);
  });

  it("replace the one a component already has", () => {
    store.getState().takeDown(DB);
    store.getState().seek(200);
    store.getState().takeDown(DB);
    expect(store.getState().outages).toHaveLength(1);
    store.getState().bringBack(DB);
    expect(store.getState().outages).toEqual([]);
  });

  it("go when their component is removed, and stay on any other edit", () => {
    store.getState().takeDown(DB);
    const before = store.getState().outages;
    const rest = sample.nodes.filter((node) => node.id !== "redis-4");
    store.getState().setSubject(subjectOf(rest));
    expect(store.getState().outages).toBe(before);
    store
      .getState()
      .setSubject(subjectOf(sample.nodes.filter((node) => node.id !== DB)));
    expect(store.getState().outages).toEqual([]);
  });
});

describe("findings", () => {
  it("follow a new name without a new run", () => {
    const { graph } = store.getState();
    store.getState().finishRun(recordRun(graph, SPIKE));
    const { run, findings } = store.getState();
    const id = findings.problem!.id;
    const nodes = sample.nodes.map((node) =>
      isPart(node) && node.id === id
        ? { ...node, data: { ...node.data, label: "Main store" } }
        : node,
    );
    store.getState().setSubject(subjectOf(nodes));
    expect(store.getState().run).toBe(run);
    expect(JSON.stringify(store.getState().findings.problem)).toContain(
      "Main store",
    );
  });
});

describe("playing", () => {
  it("starts shortly before the traffic changes", () => {
    if (SPIKE.kind === "constant") throw new Error("The sample has a spike.");
    expect(store.getState().second).toBe(SPIKE.startS - 15);
    expect(createRunStore().getState().second).toBe(1);
  });

  it("stops where someone looks, and starts again after the end", () => {
    store.getState().seek(SECONDS + 50);
    expect(store.getState()).toMatchObject({ second: SECONDS, playing: false });
    store.getState().tick();
    expect(store.getState().second).toBe(1);
  });
});

it("saves the traffic and the outages", () => {
  store.getState().takeDown(DB);
  const { outages } = store.getState();
  expect(settingsOf(store.getState())).toEqual({ profile: SPIKE, outages });
});
