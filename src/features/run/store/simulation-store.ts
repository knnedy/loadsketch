import { createStore } from "zustand/vanilla";
import { orderGraph } from "@/lib/simulation/graph";
import {
  STEADY,
  loadFactorAt,
  normalizeProfile,
  type LoadProfile,
} from "@/lib/simulation/load-profile";
import { SECONDS, type RunSettings } from "@/lib/simulation/run-settings";
import { DT, createState, step } from "@/lib/simulation/step";
import type { Frame, SimGraph, SimState } from "@/lib/simulation/types";

export const SPEEDS = [1, 5, 20, 100] as const;
export type Speed = (typeof SPEEDS)[number];

export type RunStatus = "idle" | "running" | "paused" | "finished";

export const RUN_LENGTH_SECONDS = 600;
export const TICKS_PER_SECOND = Math.round(1 / DT);

const RUN_LENGTH_TICKS = RUN_LENGTH_SECONDS * TICKS_PER_SECOND;

export interface SimulationState {
  status: RunStatus;
  speed: Speed;
  // The measured speed, set only while the device can't keep up with `speed`.
  reachedSpeed: number | null;
  // Saved with the project, and kept through Reset and edits to the diagram.
  profile: LoadProfile;
  // Ids of killed nodes. Replaced, never mutated, so selectors can compare
  // by reference.
  down: ReadonlySet<string>;
  graph: SimGraph | null;
  order: string[] | null;
  // Whether the diagram has a loop, whose work arrives one tick later.
  looped: boolean;
  signature: string;
  sim: SimState;
  frame: Frame | null;
  history: Frame[];
  configure: (graph: SimGraph) => void;
  play: () => void;
  pause: () => void;
  stepOnce: () => void;
  reset: () => void;
  setSpeed: (speed: Speed) => void;
  setProfile: (profile: LoadProfile) => void;
  kill: (id: string) => void;
  revive: (id: string) => void;
  toggleDown: (id: string) => void;
  reviveAll: () => void;
  loadSettings: (settings: RunSettings) => void;
  // Runs up to `ticks`, stopping early once `budgetMs` of real time is used,
  // and returns how many it ran.
  advance: (ticks: number, budgetMs?: number) => number;
  setReachedSpeed: (speed: number | null) => void;
}

export type SimulationStore = ReturnType<typeof createSimulationStore>;

function fresh(): Pick<SimulationState, "sim" | "frame" | "history"> {
  return { sim: createState(), frame: null, history: [] };
}

function signatureOf(graph: SimGraph): string {
  const nodes = graph.nodes.map((node) => node.id).sort();
  const edges = graph.edges
    .map((edge) => `${edge.id}:${edge.source}>${edge.target}`)
    .sort();
  return `${nodes.join(",")}|${edges.join(",")}`;
}

export function runSettingsOf(
  state: Pick<SimulationState, "profile" | "down">,
): RunSettings {
  return {
    profile: state.profile,
    outages: [...state.down]
      .sort()
      .map((id) => ({ id, from: 0, until: SECONDS })),
  };
}

export function createSimulationStore(
  settings: RunSettings = { profile: STEADY, outages: [] },
) {
  return createStore<SimulationState>()((set, get) => ({
    status: "idle",
    speed: 1,
    reachedSpeed: null,
    profile: settings.profile,
    down: new Set(settings.outages.map(({ id }) => id)),
    graph: null,
    order: null,
    looped: false,
    signature: "",
    ...fresh(),
    configure: (graph) => {
      const signature = signatureOf(graph);
      const ordered = orderGraph(graph);
      const order = ordered.ok ? ordered.order : null;
      const looped = ordered.ok && ordered.looped.length > 0;

      // Settings can change mid-run. Making a call sync or async can also
      // change whether a loop may run, which is handled like a new shape.
      const runnable = order !== null;
      if (
        signature === get().signature &&
        runnable === (get().order !== null)
      ) {
        set({ graph, order, looped });
        return;
      }

      // A fault belongs to a node that still exists, so a deleted node's
      // fault goes with it.
      const killable = new Set(
        graph.nodes.filter((node) => node.role !== "source").map((n) => n.id),
      );
      const previous = get().down;
      const kept = [...previous].filter((id) => killable.has(id));

      const { status } = get();
      const inProgress = status === "running" || status === "paused";
      set({
        graph,
        signature,
        down: kept.length === previous.size ? previous : new Set(kept),
        order,
        looped,
        status: runnable && inProgress ? status : "idle",
        ...fresh(),
      });
    },
    play: () => {
      const { order, status } = get();
      if (!order) return;
      if (status === "finished") set(fresh());
      set({ status: "running" });
    },
    pause: () => {
      if (get().status === "running") set({ status: "paused" });
    },
    stepOnce: () => {
      const { order, status } = get();
      if (!order || status === "finished") return;
      set({ status: "paused" });
      get().advance(1);
    },
    reset: () => set({ status: "idle", ...fresh() }),
    setSpeed: (speed) => set({ speed, reachedSpeed: null }),
    setReachedSpeed: (reachedSpeed) => {
      if (get().reachedSpeed !== reachedSpeed) set({ reachedSpeed });
    },
    setProfile: (profile) => set({ profile: normalizeProfile(profile) }),
    kill: (id) => {
      const { graph, down } = get();
      const node = graph?.nodes.find((candidate) => candidate.id === id);
      if (!node || node.role === "source" || down.has(id)) return;
      set({ down: new Set(down).add(id) });
    },
    revive: (id) => {
      const { down } = get();
      if (!down.has(id)) return;
      const next = new Set(down);
      next.delete(id);
      set({ down: next });
    },
    toggleDown: (id) => {
      if (get().down.has(id)) get().revive(id);
      else get().kill(id);
    },
    reviveAll: () => {
      if (get().down.size === 0) return;
      set({ down: new Set<string>() });
    },
    // Faults on nodes that are missing are dropped when the diagram that comes
    // with these settings is configured.
    loadSettings: ({ profile, outages }) =>
      set({ profile, down: new Set(outages.map(({ id }) => id)) }),
    advance: (ticks, budgetMs = Infinity) => {
      const { graph, order, status, profile, down } = get();
      if (!graph || !order || status === "finished") return 0;

      const deadline = performance.now() + budgetMs;
      let done = 0;
      let sim = get().sim;
      let frame = get().frame;
      let finished = false;
      const recorded: Frame[] = [];

      while (done < ticks) {
        const load = loadFactorAt(profile, sim.tick);
        const result = step(graph, order, sim, load, down);
        sim = result.state;
        frame = result.frame;
        done += 1;
        if (sim.tick % TICKS_PER_SECOND === 0) recorded.push(frame);
        if (sim.tick >= RUN_LENGTH_TICKS) {
          finished = true;
          break;
        }
        if (performance.now() >= deadline) break;
      }

      set({
        sim,
        frame,
        status: finished ? "finished" : status,
        ...(recorded.length > 0
          ? { history: [...get().history, ...recorded] }
          : {}),
      });
      return done;
    },
  }));
}
