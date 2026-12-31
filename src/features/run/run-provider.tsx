"use client";

import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import {
  useTopologyStore,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import type { TopologyStore } from "@/features/diagram/store/topology-store";
import { slowCallIn } from "@/lib/simulation/carry-on";
import { fromTopology } from "@/lib/simulation/from-topology";
import { resolveGraph } from "@/lib/simulation/presets";
import { profileFor } from "@/lib/simulation/profiles";
import { SECONDS, type RunSettings } from "@/lib/simulation/run-settings";
import { roundDown, sentBy } from "@/lib/simulation/traffic";
import { designsIn, designTested, idsAside } from "@/lib/topology/designs";
import { isPart } from "@/lib/topology/kinds";
import { analyzeReadiness } from "@/lib/topology/readiness";
import type { AppNode } from "@/lib/topology/types";
import { createRecorder, type Recorder } from "./recorder/recorder";
import { comparisonOf, createRunStore, type RunState, type RunStore } from "./store/run-store";

// Seconds of the run in a real one: all of it takes a minute.
const SPEED = 5;
const CLIMB_SPEED = 20;
// Long enough to follow the damage back to where the traffic comes from.
const MOMENT_MS = { break: 2400, fix: 3600 };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Run {
  store: RunStore;
  recorder: Recorder;
}

const RunContext = createContext<Run | null>(null);

const inputOf = (topology: TopologyStore) => {
  const { nodes, edges, aside } = topology.getState();
  return fromTopology(aside.size ? nodes.filter(({ id }) => !aside.has(id)) : nodes, edges);
};
export const inputTextOf = (topology: TopologyStore) =>
  JSON.stringify(inputOf(topology));

// Dragging replaces nodes but not their data, and the engine reads only data.
const sameParts = (a: AppNode[], b: AppNode[]) =>
  a === b ||
  (a.length === b.length &&
    a.every((node, i) => node.id === b[i].id && node.data === b[i].data && node.parentId === b[i].parentId));

// Tells the run about each change to the diagram that matters to it.
function followDiagram(topology: TopologyStore, store: RunStore) {
  const read = () => {
    const { nodes, edges, running, aside: old } = topology.getState();
    const { designs: known, design: chosen, input: last, parts } = store.getState();
    const designs = designsIn(nodes, edges);
    // Someone who adds a design wants to try that one.
    const added = last !== "" && designs.some(({ mark }) => !known.some((design) => design.mark === mark));
    // Of two that came together, that is the first.
    const [first, ...others] = designs.filter(({ ids }) => ![...ids].some((id) => parts.has(id)));
    const design = added ? (others.length ? first.mark : undefined) : chosen;
    const aside = idsAside(designs, running ? designTested(designs, design) : null);
    if (aside.size || old.size) topology.setState({ aside });
    const input = inputOf(topology);
    const graph = resolveGraph(input);
    store.getState().setSubject({
      input: JSON.stringify(input),
      graph,
      whole: aside.size ? resolveGraph(fromTopology(nodes, edges)) : graph,
      designs,
      design,
      names: new Map(nodes.filter(isPart).map((n) => [n.id, n.data.label])),
      readiness: analyzeReadiness(aside.size ? nodes.filter(({ id }) => !aside.has(id)) : nodes, edges),
    });
  };
  read();
  const leave = topology.subscribe((now, before) => {
    const same = now.edges === before.edges && sameParts(now.nodes, before.nodes);
    if (!same || now.running !== before.running) read();
  });
  const forget = store.subscribe((now, before) => {
    if (now.design !== before.design && now.designs === before.designs) read();
  });
  return () => {
    leave();
    forget();
  };
}

// Records again when the diagram, the traffic or an outage changes.
function followSettings(store: RunStore, recorder: Recorder) {
  const start = async () => {
    const { graph, load, outages, climbing } = store.getState();
    store.setState({ pending: true });
    const done = await recorder.record({ graph, load, outages }, climbing);
    if (done) store.getState().finishRun(done.run, done.climb);
  };
  void start();
  return store.subscribe((now, before) => {
    if (
      now.input !== before.input ||
      now.load !== before.load ||
      now.climbing !== before.climbing ||
      now.outages !== before.outages
    ) {
      void start();
    }
  });
}

// Everything that decides how much it keeps up with. How much is sent now isn't
// part of that, so dragging it never starts the search again.
function aboutOf({ graph, load, outages, climbing }: RunState) {
  const sent = sentBy(graph);
  if (climbing || outages.length || sent <= 0) return null;
  const nodes = graph.nodes.map((node) => ({ ...node, rps: (node.rps / sent).toFixed(2) }));
  return JSON.stringify([nodes, graph.edges, load]);
}

// Looks for the breaking point after each run, once nothing else is waiting.
function followMost(store: RunStore, recorder: Recorder) {
  return store.subscribe(async (now, before) => {
    if (now.run === before.run || !now.run.frames.length) return;
    const about = aboutOf(now);
    if (about === now.most?.about) return;
    // The last one was about something else, so it is gone at once.
    if (now.most) store.setState({ most: null });
    if (!about) return;
    const total = await recorder.findMost({ graph: now.graph, load: now.load, outages: [] });
    if (total !== undefined) store.setState({ most: { about, total: total && roundDown(total) } });
  });
}

// What is stored somewhere is asked for because it is needed.
const NEEDED = ["database", "cache"];

// Tries the run without the wait for its slowest call, when that could help.
function followSlowCall(topology: TopologyStore, store: RunStore, recorder: Recorder) {
  return store.subscribe(async ({ run, climb, tested }, before) => {
    if (run === before.run || climb) return;
    const call = slowCallIn(run);
    const node = call && topology.getState().nodes.find(({ id }) => id === call.to);
    if (!node || !isPart(node)) return;
    if (NEEDED.includes(profileFor(node.data.componentId, node.data.category).preset)) return;
    const found = await recorder.findCarryOn(run.summary, { graph: run.graph, load: tested.profile, outages: tested.outages });
    if (store.getState().run === run) store.setState({ carryOn: { run, found } });
  });
}

export function RunProvider({
  initialRun,
  children,
}: {
  initialRun?: RunSettings;
  children: ReactNode;
}) {
  const topology = useTopologyStoreApi();
  const [value] = useState<Run>(() => ({
    store: createRunStore(initialRun),
    recorder: createRecorder(),
  }));
  const { store, recorder } = value;
  const playing = useStore(store, (s) => s.playing && s.run.frames.length > 0);
  // A climb is one long wait for the end, so it always plays fast.
  const moment = useStore(store, (s) => s.moment);
  const slow = moment?.kind === "break";
  const speed = useStore(store, (s) => (s.climb ? CLIMB_SPEED : slow && !calm() ? 1 : SPEED));

  const running = useTopologyStore((s) => s.running);

  useEffect(() => followDiagram(topology, store), [topology, store]);

  // Nothing is worked out while designing.
  useEffect(() => {
    if (!running) return;
    // Before the breaking point, which takes much longer to find.
    const ignore = followSlowCall(topology, store, recorder);
    const forget = followMost(store, recorder);
    const leave = followSettings(store, recorder);
    return () => {
      ignore();
      forget();
      leave();
      recorder.close();
      store.getState().clearRun();
    };
  }, [running, topology, store, recorder]);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      if (!document.hidden) store.getState().tick();
    }, 1000 / speed);
    return () => clearInterval(timer);
  }, [store, playing, speed]);

  useEffect(() => {
    if (!moment) return;
    const timer = setTimeout(() => store.getState().endMoment(), MOMENT_MS[moment.kind]);
    return () => clearTimeout(timer);
  }, [store, moment]);

  // Without motion a climb opens at its end.
  const climb = useStore(store, (s) => s.climb);
  useEffect(() => {
    if (climb && calm()) {
      store.getState().seek(climb.stop);
    }
  }, [store, climb]);

  // Every chart marks the present, so its place is one CSS variable.
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const mark = ({ second }: RunState) =>
      host?.style.setProperty(
        "--now",
        `${((second - 1) / (SECONDS - 1)) * 100}%`,
      );
    mark(store.getState());
    return store.subscribe((now, before) => {
      if (now.second !== before.second) mark(now);
    });
  }, [store, host]);

  return (
    <RunContext value={value}>
      <div ref={setHost} className="contents">
        {children}
      </div>
    </RunContext>
  );
}

function useRunContext() {
  const value = use(RunContext);
  if (!value) throw new Error("This needs a RunProvider around it.");
  return value;
}

export const useRunApi = () => useRunContext().store;
export const useRecorder = () => useRunContext().recorder;

export function useRun<T>(selector: (state: RunState) => T): T {
  return useStore(useRunApi(), selector);
}

// One component at the moment being shown.
export function useNow(id: string) {
  const config = useRun((s) => s.configs.get(id));
  const now = useRun((s) => s.run.frames[s.second - 1]?.nodes[id]);
  return { config, now };
}

// How much of its source's traffic a link takes. A splitter shares one stream
// between its links, and everything else decides link by link.
export function useShare(id: string) {
  const graph = useRun((s) => s.whole);
  const parts = useRun((s) => s.parts);
  const edge = graph.edges.find((item) => item.id === id);
  if (!edge) return { share: 1, splits: false };
  const splits = parts.get(edge.source)?.fanout === "split";
  if (!splits) return { share: edge.share, splits };
  const total = graph.edges
    .filter((item) => item.source === edge.source)
    .reduce((sum, item) => sum + item.share, 0);
  return { share: total > 0 ? edge.share / total : 0, splits };
}

// What the last fix did, until the diagram changes again.
export function useMessage() {
  const message = useRun((s) => (s.message?.input === s.input ? s.message : null));
  return message;
}

// The run from before the latest changes, and what is different now.
export function useComparison() {
  const before = useRun((s) => s.before);
  const run = useRun((s) => s.run);
  const names = useRun((s) => s.names);
  const tested = useRun((s) => s.tested);
  const climb = useRun((s) => s.climb);
  return useMemo(
    () => (run.summary && !climb ? comparisonOf({ before, run, names, tested }) : null),
    [before, run, names, tested, climb],
  );
}

// The climb to the limit, once it is on screen. Until the limit is reached the
// answer stays open.
export function useClimb() {
  const climb = useRun((s) => s.climb);
  const rising = useRun((s) => !!s.climb && s.playing && s.second < s.climb.at);
  return { climb, rising };
}

export const useReadOnly = () => useTopologyStore((s) => s.readOnly);
