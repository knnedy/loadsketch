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
  isEarly,
  settingsOf,
  type RunStore,
  type Subject,
} from "./run-store";

const DB = "postgresql-5";

function subjectOf(nodes: AppNode[] = sample.nodes, edges = sample.edges): Subject {
  const input = fromTopology(nodes, edges);
  return {
    input: JSON.stringify(input),
    graph: resolveGraph(input),
    names: new Map(nodes.filter(isPart).map((n) => [n.id, n.data.label])),
    readiness: analyzeReadiness(nodes, edges),
  };
}

let store: RunStore;
beforeEach(() => {
  store = createRunStore({ profile: SPIKE, outages: [] });
  store.getState().setSubject(subjectOf());
});

it("saves a goal only when there is one", () => {
  const goal = { percent: 99, ms: 300 };
  expect(settingsOf(store.getState())).not.toHaveProperty("goal");
  store.getState().loadSettings({ profile: SPIKE, outages: [], goal });
  expect(settingsOf(store.getState())).toEqual({ profile: SPIKE, outages: [], goal });
  store.getState().loadSettings({ profile: SPIKE, outages: [] });
  expect(settingsOf(store.getState())).not.toHaveProperty("goal");
});

describe("outages", () => {
  it("start at the second on screen and last a minute", () => {
    store.getState().seek(100);
    store.getState().breakIt(DB);
    expect(store.getState().outages).toEqual([{ id: DB, from: 99, until: 159 }]);
  });

  it("fit in the run when they start near its end", () => {
    store.getState().seek(SECONDS);
    store.getState().breakIt(DB);
    expect(store.getState().outages[0].until).toBe(SECONDS);
  });

  it("replace the one a component already has", () => {
    store.getState().breakIt(DB);
    store.getState().seek(200);
    store.getState().breakIt(DB);
    expect(store.getState().outages).toHaveLength(1);
    store.getState().bringBack(DB);
    expect(store.getState().outages).toEqual([]);
  });

  it("go when their component is removed, and stay on any other edit", () => {
    store.getState().breakIt(DB);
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
    state().breakIt(DB);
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
    const other = (id: string) => `x-${id}`;
    state().setSubject(
      subjectOf(
        sample.nodes.map((node) => ({ ...node, id: other(node.id) })),
        sample.edges.map((edge) => ({ ...edge, source: other(edge.source), target: other(edge.target) })),
      ),
    );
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
  store.getState().breakIt(DB);
  expect(says()).toBeNull();
  say();
  store.getState().bringBack(DB);
  expect(says()).toBeNull();
});

it("saves the traffic and the outages", () => {
  store.getState().breakIt(DB);
  const { outages } = store.getState();
  expect(settingsOf(store.getState())).toEqual({ profile: SPIKE, outages });
});

describe("looking for the limit", () => {
  const LIMIT = { id: DB, kind: "size", factor: 2, rate: 400, demand: 10, share: 0.05 } as const;
  const CLIMB = { limits: [LIMIT], load: STEADY, at: 60, stop: 68 };
  const steady = () => recordRun(store.getState().graph, STEADY);
  const climb = () => {
    store.getState().findLimit();
    store.getState().finishRun(steady(), CLIMB);
  };

  it("plays the climb from the start, stops at its end, and can play again", () => {
    climb();
    expect(store.getState()).toMatchObject({ second: 1, playing: true, climb: CLIMB });
    for (let i = 0; i < 100; i++) if (store.getState().playing) store.getState().tick();
    expect(store.getState()).toMatchObject({ second: 68, playing: false });
    store.getState().toggle();
    expect(store.getState()).toMatchObject({ second: 1, playing: true });
  });

  it("leaves the traffic and outages alone, and goes back to them", () => {
    store.getState().breakIt(DB);
    const { load, outages } = store.getState();
    climb();
    store.getState().leaveLimit();
    store.getState().finishRun(steady());
    expect(store.getState()).toMatchObject({ load, outages, climbing: false, climb: null });
  });

  it("ends when someone picks traffic or takes something down", () => {
    climb();
    store.getState().setLoad(SPIKE);
    expect(store.getState()).toMatchObject({ climbing: false, playing: true, second: 45 });
    climb();
    store.getState().breakIt(DB);
    expect(store.getState().climbing).toBe(false);
  });

  it("is never what a later run is compared with", () => {
    store.getState().finishRun(steady());
    const first = store.getState().before!.run;
    climb();
    climb();
    store.getState().clearRun();
    expect(store.getState().climbing).toBe(false);
    expect(store.getState().before!.run).toBe(first);
  });
});

describe("the moment something breaks", () => {
  const record = () => {
    const { graph, load, outages } = store.getState();
    store.getState().finishRun(recordRun(graph, load, outages));
  };
  const playTo = (second: number) => {
    while (store.getState().second < second) store.getState().tick();
  };
  const breaksAt = () => store.getState().findings.problem!.second;

  it("is shown once, when the run gets there, and not given away before", () => {
    record();
    expect(isEarly(store.getState())).toBe(true);
    playTo(breaksAt() - 1);
    expect(store.getState().moment).toBeNull();
    playTo(breaksAt());
    const { moment, findings } = store.getState();
    expect(moment?.kind).toBe("break");
    expect([...moment!.says.keys()]).toEqual([findings.problem!.id]);
    expect(isEarly(store.getState())).toBe(false);

    store.getState().endMoment();
    playTo(SECONDS);
    store.getState().tick();
    expect(isEarly(store.getState())).toBe(false);
    playTo(breaksAt());
    expect(store.getState().moment).toBeNull();
  });

  it("is left out for someone who looks for themselves", () => {
    record();
    store.getState().seek(2);
    expect(isEarly(store.getState())).toBe(false);
    playTo(breaksAt());
    expect(store.getState().moment).toBeNull();
  });

  it("comes at once when someone takes a part down, and brings it back", () => {
    record();
    store.getState().breakIt(DB);
    record();
    expect(store.getState().moment?.kind).toBe("break");
    expect(store.getState().moment?.says.has(DB)).toBe(true);
    store.getState().bringBack(DB);
    record();
    expect(store.getState().moment?.kind).toBe("fix");
  });

  it("says on the component what a fix changed, but not after an undo", () => {
    record();
    const fix = () => {
      const { input } = store.getState();
      store.getState().setMessage({ text: "", changed: true, input, says: new Map([[DB, "300/s, now 650/s"]]) });
    };
    fix();
    record();
    expect(store.getState().moment?.says.get(DB)).toBe("300/s, now 650/s");
    fix();
    store.getState().setSubject({ ...subjectOf(), input: "undone" });
    record();
    expect(store.getState().moment).toBeNull();
  });
});
