import { beforeEach, describe, expect, it } from "vitest";
import { fromTopology } from "@/lib/simulation/from-topology";
import { resolveGraph } from "@/lib/simulation/presets";
import { recordRun } from "@/lib/simulation/recording";
import { STEADY } from "@/lib/simulation/load-profile";
import { SECONDS } from "@/lib/simulation/run-settings";
import { isPart } from "@/lib/topology/kinds";
import { analyzeReadiness } from "@/lib/topology/readiness";
import { sample, SPIKE } from "@/lib/topology/sample";
import type { AppNode } from "@/lib/topology/types";
import {
  comparisonOf,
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

describe("comparing", () => {
  const state = () => store.getState();
  const finish = () => {
    store.setState({ pending: true });
    state().finishRun(recordRun(state().graph, state().load, state().outages));
  };
  const bigger = (capacity?: number) =>
    subjectOf(sample.nodes.map((node) =>
      isPart(node) && node.id === DB ? { ...node, data: { ...node.data, capacity } } : node,
    ));
  const original = sample.nodes.filter(isPart).find((node) => node.id === DB)!.data.capacity;

  it("shows nothing until something is different", () => {
    finish();
    expect(comparisonOf(state())).toBeNull();
    const { lost } = state().findings;
    state().setSubject(bigger(9000));
    expect(comparisonOf(state())).toBeNull();
    finish();
    expect(comparisonOf(state())).toMatchObject({ before: { lost }, changes: [{}] });
    expect(state().findings.lost).toBeLessThan(lost);
    state().setSubject(bigger(original));
    finish();
    expect(comparisonOf(state())).toBeNull();
  });

  it("adds up changes of one kind", () => {
    finish();
    state().setSubject(bigger(5000));
    finish();
    state().setSubject(bigger(9000));
    finish();
    expect(comparisonOf(state())?.changes[0].text).toContain(`${original}/s → 9,000/s`);
  });

  it("never mixes a change to the design with a change to its test", () => {
    finish();
    state().setLoad(STEADY);
    finish();
    expect(comparisonOf(state())?.changes).toMatchObject([{ subject: "Traffic" }]);
    const { lost } = state().findings;
    state().setSubject(bigger(9000));
    finish();
    expect(comparisonOf(state())).toMatchObject({ before: { lost }, changes: [{ kind: "design" }] });
    state().takeDown(DB);
    finish();
    expect(comparisonOf(state())?.changes).toMatchObject([{ kind: "test" }]);
    state().bringBack(DB);
    finish();
    expect(comparisonOf(state())).toBeNull();
  });

  it("compares the next run with how the last one ended", () => {
    finish();
    state().setSubject(bigger(5000));
    finish();
    state().clearRun();
    expect(comparisonOf(state())?.before.graph.nodes.find(({ id }) => id === DB)?.capacity).toBe(5000);
    state().setSubject(bigger(9000));
    finish();
    expect(comparisonOf(state())?.changes[0].text).toContain("5,000/s → 9,000/s");
  });

  it("starts over when another design is opened", () => {
    finish();
    state().setSubject(subjectOf(sample.nodes.map((node) => ({ ...node, id: `x-${node.id}` }))));
    finish();
    expect(comparisonOf(state())).toBeNull();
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

it("plays a new kind of traffic from just before it changes", () => {
  store.getState().setLoad(STEADY);
  store.getState().seek(250);
  store.getState().setLoad({ kind: "spike", startS: 60, durationS: 120, factor: 3 });
  expect(store.getState()).toMatchObject({ second: 45, playing: true });
  store.getState().seek(100);
  store.getState().setLoad({ kind: "spike", startS: 60, durationS: 120, factor: 5 });
  expect(store.getState()).toMatchObject({ second: 100, playing: false });
});

it("forgets what a fix said once the traffic or an outage changes", () => {
  const says = () => store.getState().message;
  const say = () => store.getState().setMessage({ text: "Fixed", changed: true, input: "" });
  say();
  store.getState().setLoad(STEADY);
  expect(says()).toBeNull();
  say();
  store.getState().takeDown(DB);
  expect(says()).toBeNull();
  say();
  store.getState().bringBack(DB);
  expect(says()).toBeNull();
});

it("saves the traffic and the outages", () => {
  store.getState().takeDown(DB);
  const { outages } = store.getState();
  expect(settingsOf(store.getState())).toEqual({ profile: SPIKE, outages });
});
