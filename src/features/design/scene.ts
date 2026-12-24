import { orderGraph } from "@/lib/simulation/graph";
import { loadFactorAt, type LoadProfile } from "@/lib/simulation/load-profile";
import {
  resolveGraph,
  type NodeOverrides,
  type PresetKey,
} from "@/lib/simulation/presets";
import { createState, step } from "@/lib/simulation/step";
import { summarizeRun } from "@/lib/simulation/summary";
import type {
  Frame,
  NodeFrame,
  SimGraph,
  SimNode,
} from "@/lib/simulation/types";

export const NODE = { width: 204, height: 142 };
export const SCENE = { width: 1268, height: 420 };
export const SECONDS = 300;

export interface SceneNode {
  id: string;
  label: string;
  icon: string;
  preset: PresetKey;
  x: number;
  y: number;
  config: NodeOverrides;
}

const node = (
  id: string,
  label: string,
  icon: string,
  preset: PresetKey,
  [x, y]: [number, number],
  config: NodeOverrides = {},
): SceneNode => ({ id, label, icon, preset, x, y, config });

// The built-in "Three-tier web app" template, laid out for the preview.
export const sceneNodes: SceneNode[] = [
  node("client", "Clients", "lucide:users", "client", [0, 139], { rps: 2000 }),
  node("cdn", "Cloudflare CDN", "logos:cloudflare-icon", "cache", [266, 139], {
    capacity: 20000,
    hitRatio: 0.6,
  }),
  node("lb", "Nginx", "logos:nginx", "loadBalancer", [532, 139]),
  node("api-1", "API server 1", "logos:nodejs-icon", "compute", [798, 0], {
    capacity: 1500,
  }),
  node("api-2", "API server 2", "logos:nodejs-icon", "compute", [798, 278], {
    capacity: 1500,
  }),
  node("redis", "Redis", "logos:redis", "cache", [1064, 0]),
  node("db", "PostgreSQL", "logos:postgresql", "database", [1064, 278], {
    capacity: 300,
    buffer: 1000,
  }),
];

export const nodeById = new Map(sceneNodes.map((item) => [item.id, item]));

export const sceneEdges = [
  ["client", "cdn"],
  ["cdn", "lb"],
  ["lb", "api-1"],
  ["lb", "api-2"],
  ["api-1", "redis"],
  ["api-2", "redis"],
  ["redis", "db"],
].map(([source, target]) => ({ id: `${source}>${target}`, source, target }));

export type Overrides = Record<string, NodeOverrides>;

export function buildScene(overrides: Overrides = {}): {
  graph: SimGraph;
  order: string[];
} {
  const graph = resolveGraph({
    nodes: sceneNodes.map(({ id, preset, config }) => ({
      id,
      preset,
      overrides: { ...config, ...overrides[id] },
    })),
    edges: sceneEdges.map((edge) => ({ ...edge, mode: "sync" })),
  });
  const ordered = orderGraph(graph);
  if (!ordered.ok) throw new Error(ordered.error);
  return { graph, order: ordered.order };
}

// The whole run, one frame per simulated second.
export function recordRun(overrides: Overrides, profile: LoadProfile) {
  const { graph, order } = buildScene(overrides);
  let state = createState();
  const frames: Frame[] = [];
  while (frames.length < SECONDS) {
    const load = loadFactorAt(profile, state.tick);
    const result = step(graph, order, state, load);
    state = result.state;
    if (state.tick % 10 === 0) frames.push(result.frame);
  }
  return { graph, frames, summary: summarizeRun(frames, graph)! };
}

const lossOf = (overrides: Overrides, profile: LoadProfile) => {
  const { summary } = recordRun(overrides, profile);
  return summary.dropped + summary.lost;
};

const CAPACITY_STEP = 10;

// The smallest capacity for one component that loses nothing, found by
// running the engine again. Null when capacity alone does not fix it.
export function findCapacity(
  id: string,
  overrides: Overrides,
  profile: LoadProfile,
): number | null {
  const current = buildScene(overrides).graph.nodes.find((n) => n.id === id)!;
  const loses = (steps: number) =>
    lossOf(
      {
        ...overrides,
        [id]: { ...overrides[id], capacity: steps * CAPACITY_STEP },
      },
      profile,
    ) >= 1;

  let low = Math.ceil(current.capacity / CAPACITY_STEP);
  let high = low * 8;
  if (loses(high)) return null;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (loses(middle)) low = middle;
    else high = middle;
  }
  return high * CAPACITY_STEP;
}

export type Health = "idle" | "fine" | "warm" | "hot";

export function healthOf(frame: NodeFrame | undefined): Health {
  if (!frame || frame.offered < 0.5) return "idle";
  if (frame.dropped >= 0.5 || frame.timedOut >= 0.5) return "hot";
  return frame.queue >= 1 || frame.utilization >= 0.85 ? "warm" : "fine";
}

// Requests a component works on at the same time (Little's law).
export function slotsOf(config: SimNode) {
  const total = config.capacity * config.instances;
  return Number.isFinite(total)
    ? Math.max(1, Math.round((total * config.latencyMs) / 1000))
    : 0;
}

export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
