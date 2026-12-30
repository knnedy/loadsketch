import { createStore } from "zustand/vanilla";
import type { CarryOn } from "@/lib/simulation/carry-on";
import { changesBetween, differInKind, type Tested } from "@/lib/simulation/changes";
import { damageFrom } from "@/lib/simulation/damage";
import { findingsOf, type Findings } from "@/lib/simulation/findings";
import {
  normalizeProfile,
  STEADY,
  type LoadProfile,
} from "@/lib/simulation/load-profile";
import type { Climb } from "@/lib/simulation/limits";
import { emptyRun, type Run } from "@/lib/simulation/recording";
import {
  SECONDS,
  type Outage,
  type RunSettings,
} from "@/lib/simulation/run-settings";
import type { SimGraph, SimNode } from "@/lib/simulation/types";
import type { Design, Testing } from "@/lib/topology/designs";
import { analyzeReadiness, type Readiness } from "@/lib/topology/readiness";


const OUTAGE_SECONDS = 60;
const LEAD_SECONDS = 15;

// What a run needs to know about the diagram.
export interface Subject {
  // The graph as text, to tell whether anything the engine reads changed.
  input: string;
  graph: SimGraph;
  // With the designs that are not tested now.
  whole: SimGraph;
  // Every design on the canvas, if there is more than one, and the one chosen
  // to test. Without a choice it is the newest.
  designs: Design[];
  design?: Testing;
  names: Map<string, string>;
  readiness: Readiness;
}

// What the last fix did, and the diagram it left behind.
export interface Message {
  text: string;
  changed: boolean;
  input: string;
  // What to say on the components it changed.
  says?: Map<string, string>;
}

// Something just broke or was fixed, and the canvas shows it once.
export interface Moment {
  kind: "break" | "fix";
  // The components it is about, with a few words for a fix.
  says: Map<string, string>;
  // How far everything else that was hurt is from them.
  steps: Map<string, number>;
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
  // Looking for the most traffic it can take. `climb` is set once the run on
  // screen is that climb, and `resting` is the run from before it.
  climbing: boolean;
  climb: Climb | null;
  resting: Before | null;
  // The components of that run, and those of the diagram as it is now.
  configs: Map<string, SimNode>;
  parts: Map<string, SimNode>;
  message: Message | null;
  moment: Moment | null;
  // What the next run shows as a moment, because someone just caused it.
  coming: Pick<Moment, "kind" | "says"> | null;
  // Whether the run on screen is watched from its start. Only then is its first
  // problem kept for the moment it happens.
  watching: "soon" | "yes" | "no";
  // The traffic is being dragged, so what is said about it stays calm.
  adjusting: boolean;
  // The most traffic the design keeps up with, and the design that is about.
  most: { about: string; total: number | null } | null;
  // A slow call that nobody may have to wait for, and the run it is about.
  carryOn: { run: Run; found: CarryOn | null } | null;
  // The component whose size is being worked out.
  fixing: string | null;

  second: number;
  playing: boolean;

  setSubject: (subject: Subject) => void;
  finishRun: (run: Run, climb?: Climb | null) => void;
  findLimit: () => void;
  leaveLimit: () => void;
  // Forgets the run, not the traffic and outages it was for.
  clearRun: () => void;
  setLoad: (load: LoadProfile) => void;
  // Takes it down for a minute, unless it only loses copies or gets slow.
  breakIt: (id: string, how?: Pick<Outage, "copies" | "slow">) => void;
  // Plays this from where it starts to matter, with nothing else going on.
  tryOut: (load: LoadProfile, down: string | null) => void;
  bringBack: (id: string) => void;
  changeOutage: (outage: Outage) => void;
  chooseDesign: (design: Testing) => void;
  loadSettings: (settings: RunSettings) => void;
  setMessage: (message: Message | null) => void;
  setFixing: (id: string | null) => void;
  endMoment: () => void;
  setAdjusting: (adjusting: boolean) => void;
  toggle: () => void;
  seek: (second: number) => void;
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

// A climb is never compared with, so the run from before it stands in.
const lastOf = (state: RunState) =>
  state.climb ? state.resting : state.run.summary ? asBefore(state) : null;

// Whether its first problem is worth a moment: it starts during the run, and
// requests are lost.
const breaks = ({ findings: { problem }, climb }: Pick<RunState, "findings" | "climb">) =>
  !climb && problem && !problem.covered && problem.cause !== "errors" ? problem : null;

// The problem is still to come, and nobody has seen it.
export const isEarly = (state: RunState) =>
  state.watching === "yes" && state.second < (breaks(state)?.second ?? 0);

export const settingsOf = ({
  load,
  outages,
  design,
}: Pick<RunState, "load" | "outages" | "design">): RunSettings => ({
  profile: load,
  outages,
  ...(design !== undefined && { design }),
});

export function createRunStore(
  settings: RunSettings = { profile: STEADY, outages: [] },
) {
  return createStore<RunState>()((set, get) => ({
    input: "",
    graph: EMPTY,
    whole: EMPTY,
    designs: [],
    design: settings.design,
    names: new Map(),
    readiness: analyzeReadiness([], []),
    load: settings.profile,
    outages: settings.outages,
    run: emptyRun(EMPTY),
    pending: true,
    findings: findingsOf(emptyRun(EMPTY), new Map()),
    tested: settings,
    before: null,
    climbing: false,
    climb: null,
    resting: null,
    configs: new Map(),
    parts: new Map(),
    message: null,
    moment: null,
    coming: null,
    watching: "soon",
    adjusting: false,
    most: null,
    carryOn: null,
    fixing: null,
    second: startOf(settings.profile),
    playing: true,

    setSubject: (subject) => {
      const { input, outages, run } = get();
      const findings = findingsOf(run, subject.names);
      if (subject.input === input) {
        const { graph: _, ...rest } = subject;
        set({ ...rest, parts: byId(subject.whole), findings });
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
        coming: null,
        parts: byId(subject.whole),
        findings,
        outages: kept.length === outages.length ? outages : kept,
      });
    },
    finishRun: (run, climb = null) => {
      const last = lastOf(get());
      const { coming, second, playing, watching, run: old } = get();
      const from = coming?.kind === "break" ? run : old;
      const moment = coming && {
        ...coming,
        steps: damageFrom([...coming.says.keys()], from.graph, from.frames[second - 1]),
      };
      const watch = watching === "soon" && playing && !moment;
      set({ moment, coming: null, watching: watch ? "yes" : "no" });
      if (climb) {
        set({
          run,
          climb,
          resting: last,
          pending: false,
          findings: findingsOf(run, get().names),
          configs: byId(run.graph),
          second: 1,
          playing: true,
        });
        return;
      }
      set({
        run,
        climb: null,
        resting: null,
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
      const last = lastOf(state);
      if (last && (!state.pending || state.climb)) set({ before: last });
      const run = emptyRun(EMPTY);
      set({
        run,
        pending: true,
        findings: findingsOf(run, new Map()),
        configs: new Map(),
        climbing: false,
        climb: null,
        resting: null,
        message: null,
        moment: null,
        coming: null,
        watching: "soon",
        second: startOf(get().load),
        playing: true,
      });
    },
    // Another design has nothing to do with the last run, so it starts afresh.
    chooseDesign: (design) => {
      get().clearRun();
      set({ design, before: null });
    },
    findLimit: () => set({ climbing: true, message: null }),
    leaveLimit: () =>
      set({ climbing: false, message: null, second: startOf(get().load), playing: true, watching: "soon" }),
    // What a fix said was about the traffic and outages there were then.
    setLoad: (next) => {
      const load = normalizeProfile(next);
      // Another kind of traffic plays from where it starts to matter.
      const replay = (load.kind !== get().load.kind || get().climbing) && {
        second: startOf(load),
        playing: true,
        watching: "soon" as const,
      };
      set({ load, message: null, climbing: false, ...replay });
    },
    breakIt: (id, how) => {
      const { outages, second } = get();
      // The second on screen is the first one down, so it shows at once.
      const from = Math.min(second - 1, SECONDS - OUTAGE_SECONDS);
      set({
        coming: { kind: "break", says: new Map([[id, ""]]) },
        message: null,
        climbing: false,
        outages: [
          ...outages.filter((outage) => outage.id !== id),
          { id, from, until: from + OUTAGE_SECONDS, ...how },
        ],
      });
    },
    tryOut: (next, down) => {
      const load = normalizeProfile(next);
      const from = OUTAGE_SECONDS;
      set({
        load,
        outages: down ? [{ id: down, from, until: from + OUTAGE_SECONDS }] : [],
        message: null,
        climbing: false,
        second: down ? from - LEAD_SECONDS : startOf(load),
        playing: true,
        watching: "soon",
      });
    },
    bringBack: (id) => {
      const slow = get().outages.some((outage) => outage.id === id && outage.slow);
      set({
        message: null,
        climbing: false,
        coming: { kind: "fix", says: new Map([[id, slow ? "At full speed again" : "Back up"]]) },
        outages: get().outages.filter((outage) => outage.id !== id),
      });
    },
    changeOutage: (next) =>
      set({
        message: null,
        climbing: false,
        outages: get().outages.map((outage) =>
          outage.id === next.id ? next : outage,
        ),
      }),
    loadSettings: ({ profile, outages, design }) =>
      set({ load: profile, outages, design, climbing: false, second: startOf(profile) }),
    setMessage: (message) =>
      set({ message, ...(message?.says && { coming: { kind: "fix", says: message.says } }) }),
    endMoment: () => set({ moment: null }),
    setAdjusting: (adjusting) => set({ adjusting }),
    setFixing: (fixing) => set({ fixing }),

    toggle: () => {
      const { playing, climb, second } = get();
      // A climb that has played out starts again.
      const again = !playing && climb?.stop === second && { second: 1 };
      set({ playing: !playing, ...again });
    },
    seek: (second) =>
      set({
        second: Math.min(SECONDS, Math.max(1, second)),
        playing: false,
        moment: null,
        watching: "no",
      }),
    tick: () => {
      const { second, climb } = get();
      if (second + 1 === climb?.stop) {
        set({ second: climb.stop, playing: false });
        return;
      }
      const next = second >= SECONDS ? 1 : second + 1;
      const { run, watching } = get();
      const problem = breaks(get());
      if (problem?.second !== next || watching !== "yes") {
        set({ second: next });
        return;
      }
      const steps = damageFrom([problem.id], run.graph, run.frames[next - 1]);
      set({ second: next, watching: "no", moment: { kind: "break", says: new Map([[problem.id, ""]]), steps } });
    },
  }));
}
