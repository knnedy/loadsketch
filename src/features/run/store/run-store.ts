import { createStore } from "zustand/vanilla";
import { changesBetween, differInKind, type Tested } from "@/lib/simulation/changes";
import { findingsOf, type Findings } from "@/lib/simulation/findings";
import {
  normalizeProfile,
  STEADY,
  type LoadProfile,
} from "@/lib/simulation/load-profile";
import { emptyRun, type Run } from "@/lib/simulation/recording";
import {
  SECONDS,
  type Outage,
  type RunSettings,
} from "@/lib/simulation/run-settings";
import type { SimGraph, SimNode } from "@/lib/simulation/types";
import { analyzeReadiness, type Readiness } from "@/lib/topology/readiness";

export const SPEEDS = [1, 5, 20] as const;
export type Speed = (typeof SPEEDS)[number];

const OUTAGE_SECONDS = 60;
const LEAD_SECONDS = 15;

// What a run needs to know about the diagram.
export interface Subject {
  // The graph as text, to tell whether anything the engine reads changed.
  input: string;
  graph: SimGraph;
  names: Map<string, string>;
  readiness: Readiness;
}

// What the last fix did, and the diagram it left behind.
export interface Message {
  text: string;
  changed: boolean;
  input: string;
}

// The run from before the latest changes, to compare with. Those are all to the
// design or all to the traffic and outages, so it is clear what made the difference.
export interface Before extends Tested {
  run: Run;
  answered: number;
  lost: number;
}

export interface RunState extends Subject {
  // Saved with the project.
  load: LoadProfile;
  outages: Outage[];

  run: Run;
  // The run on screen is not from the current diagram and settings yet.
  pending: boolean;
  findings: Findings;
  // The traffic and outages of the run on screen.
  tested: RunSettings;
  before: Before | null;
  // The components of that run, and those of the diagram as it is now.
  configs: Map<string, SimNode>;
  parts: Map<string, SimNode>;
  message: Message | null;
  // The component whose size is being worked out.
  fixing: string | null;

  second: number;
  playing: boolean;
  speed: Speed;

  setSubject: (subject: Subject) => void;
  finishRun: (run: Run) => void;
  // Forgets the run, not the traffic and outages it was for.
  clearRun: () => void;
  setLoad: (load: LoadProfile) => void;
  takeDown: (id: string) => void;
  bringBack: (id: string) => void;
  changeOutage: (outage: Outage) => void;
  loadSettings: (settings: RunSettings) => void;
  setMessage: (message: Message | null) => void;
  setFixing: (id: string | null) => void;
  toggle: () => void;
  seek: (second: number) => void;
  setSpeed: (speed: Speed) => void;
  tick: () => void;
}

export type RunStore = ReturnType<typeof createRunStore>;

const EMPTY: SimGraph = { nodes: [], edges: [] };

const byId = ({ nodes }: SimGraph) =>
  new Map(nodes.map((node) => [node.id, node]));

// Just before the change in traffic, so it is the first thing people see.
const startOf = (load: LoadProfile) =>
  load.kind === "constant"
    ? 1
    : Math.min(SECONDS, Math.max(1, load.startS - LEAD_SECONDS));

type Compared = Pick<RunState, "before" | "run" | "names" | "tested">;

const testedOf = ({ run, names, tested }: Omit<Compared, "before">): Tested => ({
  graph: run.graph,
  names,
  load: tested.profile,
  outages: tested.outages,
});

// Null until something is different from the run before.
export function comparisonOf(state: Compared) {
  const { before } = state;
  if (!before) return null;
  const changes = changesBetween(before, testedOf(state));
  return changes.length > 0 ? { before, changes } : null;
}

const asBefore = (state: RunState): Before => ({
  ...testedOf(state),
  run: state.run,
  answered: state.findings.answered,
  lost: state.findings.lost,
});

export const settingsOf = ({
  load,
  outages,
}: Pick<RunState, "load" | "outages">): RunSettings => ({
  profile: load,
  outages,
});

export function createRunStore(
  settings: RunSettings = { profile: STEADY, outages: [] },
) {
  return createStore<RunState>()((set, get) => ({
    input: "",
    graph: EMPTY,
    names: new Map(),
    readiness: analyzeReadiness([], []),
    load: settings.profile,
    outages: settings.outages,
    run: emptyRun(EMPTY),
    pending: true,
    findings: findingsOf(emptyRun(EMPTY), new Map()),
    tested: settings,
    before: null,
    configs: new Map(),
    parts: new Map(),
    message: null,
    fixing: null,
    second: startOf(settings.profile),
    playing: true,
    speed: 5,

    setSubject: (subject) => {
      const { input, outages, run } = get();
      const findings = findingsOf(run, subject.names);
      if (subject.input === input) {
        set({ names: subject.names, readiness: subject.readiness, findings });
        return;
      }
      // An outage goes with its component. Traffic can't be taken down.
      const breakable = new Set(
        subject.graph.nodes
          .filter((node) => node.role !== "source")
          .map((node) => node.id),
      );
      const kept = outages.filter(({ id }) => breakable.has(id));
      set({
        ...subject,
        parts: byId(subject.graph),
        findings,
        outages: kept.length === outages.length ? outages : kept,
      });
    },
    finishRun: (run) => {
      const last = get().run.summary ? asBefore(get()) : null;
      set({
        run,
        pending: false,
        findings: findingsOf(run, get().names),
        tested: settingsOf(get()),
        configs: byId(run.graph),
      });
      const { before } = get();
      const ids = new Set(run.graph.nodes.map((node) => node.id));
      // The first run, or another design altogether.
      if (run.summary && !before?.graph.nodes.some(({ id }) => ids.has(id))) {
        set({ before: asBefore(get()) });
      } else if (before && last) {
        const step = changesBetween(last, testedOf(get()));
        if (differInKind(changesBetween(before, last), step)) set({ before: last });
      }
    },
    clearRun: () => {
      // The next run is compared with how this one ended.
      const state = get();
      if (!state.pending && state.run.summary) set({ before: asBefore(state) });
      const run = emptyRun(EMPTY);
      set({
        run,
        pending: true,
        findings: findingsOf(run, new Map()),
        configs: new Map(),
        message: null,
        second: startOf(get().load),
        playing: true,
      });
    },
    // What a fix said was about the traffic and outages there were then.
    setLoad: (next) => {
      const load = normalizeProfile(next);
      // Another kind of traffic plays from where it starts to matter.
      const replay = load.kind !== get().load.kind && { second: startOf(load), playing: true };
      set({ load, message: null, ...replay });
    },
    takeDown: (id) => {
      const { outages, second } = get();
      // The second on screen is the first one down, so it shows at once.
      const from = Math.min(second - 1, SECONDS - OUTAGE_SECONDS);
      set({
        message: null,
        outages: [
          ...outages.filter((outage) => outage.id !== id),
          { id, from, until: from + OUTAGE_SECONDS },
        ],
      });
    },
    bringBack: (id) =>
      set({ message: null, outages: get().outages.filter((outage) => outage.id !== id) }),
    changeOutage: (next) =>
      set({
        message: null,
        outages: get().outages.map((outage) =>
          outage.id === next.id ? next : outage,
        ),
      }),
    loadSettings: ({ profile, outages }) =>
      set({ load: profile, outages, second: startOf(profile) }),
    setMessage: (message) => set({ message }),
    setFixing: (fixing) => set({ fixing }),

    toggle: () => set({ playing: !get().playing }),
    seek: (second) =>
      set({ second: Math.min(SECONDS, Math.max(1, second)), playing: false }),
    setSpeed: (speed) => set({ speed }),
    tick: () => {
      const { second } = get();
      set({ second: second >= SECONDS ? 1 : second + 1 });
    },
  }));
}
