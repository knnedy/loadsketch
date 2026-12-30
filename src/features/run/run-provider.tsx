"use client";

import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import {
  useTopologyStore,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import type { TopologyStore } from "@/features/diagram/store/topology-store";
import { fromTopology } from "@/lib/simulation/from-topology";
import { checkGoal, type Goal, type GoalResult } from "@/lib/simulation/goal";
import { resolveGraph } from "@/lib/simulation/presets";
import { SECONDS, type RunSettings } from "@/lib/simulation/run-settings";
import type { Run as EngineRun } from "@/lib/simulation/recording";
import type { Frame } from "@/lib/simulation/types";
import { roundDown, sentBy } from "@/lib/simulation/traffic";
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
  const { nodes, edges } = topology.getState();
  return fromTopology(nodes, edges);
};
export const inputTextOf = (topology: TopologyStore) =>
  JSON.stringify(inputOf(topology));

// Dragging replaces nodes but not their data, and the engine reads only data.
const sameParts = (a: AppNode[], b: AppNode[]) =>
  a === b ||
  (a.length === b.length &&
    a.every((node, i) => node.id === b[i].id && node.data === b[i].data));

// Tells the run about each change to the diagram that matters to it.
function followDiagram(topology: TopologyStore, store: RunStore) {
  const read = () => {
    const { nodes, edges } = topology.getState();
    const input = inputOf(topology);
    store.getState().setSubject({
      input: JSON.stringify(input),
      graph: resolveGraph(input),
      names: new Map(nodes.filter(isPart).map((n) => [n.id, n.data.label])),
      readiness: analyzeReadiness(nodes, edges),
    });
  };
  read();
  return topology.subscribe((now, before) => {
    if (now.edges === before.edges && sameParts(now.nodes, before.nodes)) return;
    read();
  });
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
    const forget = followMost(store, recorder);
    const leave = followSettings(store, recorder);
    return () => {
      forget();
      leave();
      recorder.close();
      store.getState().clearRun();
    };
  }, [running, store, recorder]);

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
  const graph = useRun((s) => s.graph);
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

// Working it out takes a moment, and several parts of the screen ask the same.
const results = new WeakMap<Frame[], Map<string, GoalResult | null>>();
export function resultOf({ frames, graph }: Pick<EngineRun, "frames" | "graph">, goal: Goal) {
  const known = results.get(frames) ?? new Map<string, GoalResult | null>();
  results.set(frames, known);
  const key = `${goal.percent} ${goal.ms}`;
  if (!known.has(key)) known.set(key, checkGoal(frames, graph, goal));
  return known.get(key)!;
}

// The goal, and how the run on screen does. Null without one, and while looking for
// the limit, which is another question.
export function useGoal() {
  const goal = useRun((s) => s.goal);
  const run = useRun((s) => s.run);
  const climb = useRun((s) => s.climb);
  if (!goal || climb || !run.summary) return null;
  const result = resultOf(run, goal);
  return result && { goal, result };
}

// The climb to the limit, once it is on screen. Until the limit is reached the
// answer stays open.
export function useClimb() {
  const climb = useRun((s) => s.climb);
  const rising = useRun((s) => !!s.climb && s.playing && s.second < s.climb.at);
  return { climb, rising };
}

export const useReadOnly = () => useTopologyStore((s) => s.readOnly);
