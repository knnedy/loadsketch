import { orderGraph } from "@/lib/simulation/graph";
import { loadFactorAt, type LoadProfile } from "@/lib/simulation/load-profile";
import {
  resolveGraph,
  type GraphInput,
  type NodeOverrides,
  type PresetKey,
} from "@/lib/simulation/presets";
import { createState, step } from "@/lib/simulation/step";
import type { Frame, NodeFrame, SimGraph } from "@/lib/simulation/types";

export const NODE_WIDTH = 180;
export const NODE_HEIGHT = 86;
export const SCENE_WIDTH = 1120;
export const SCENE_HEIGHT = 400;

export interface SceneNode {
  id: string;
  label: string;
  note: string;
  icon: string;
  preset: PresetKey;
  x: number;
  y: number;
  config: NodeOverrides;
}

// The built-in "Three-tier web app" template, laid out for the preview.
export const sceneNodes: SceneNode[] = [
  {
    id: "client",
    label: "Clients",
    note: "sends traffic",
    icon: "lucide:users",
    preset: "client",
    x: 0,
    y: 154,
    config: { rps: 2000 },
  },
  {
    id: "cdn",
    label: "CDN",
    note: "60% hit ratio",
    icon: "logos:cloudflare-icon",
    preset: "cache",
    x: 235,
    y: 154,
    config: { capacity: 20000, hitRatio: 0.6 },
  },
  {
    id: "lb",
    label: "Load balancer",
    note: "round robin",
    icon: "logos:nginx",
    preset: "loadBalancer",
    x: 470,
    y: 154,
    config: {},
  },
  {
    id: "api-1",
    label: "API server 1",
    note: "stateless",
    icon: "lucide:server",
    preset: "compute",
    x: 705,
    y: 20,
    config: { capacity: 1500 },
  },
  {
    id: "api-2",
    label: "API server 2",
    note: "stateless",
    icon: "lucide:server",
    preset: "compute",
    x: 705,
    y: 288,
    config: { capacity: 1500 },
  },
  {
    id: "redis",
    label: "Redis",
    note: "80% hit ratio",
    icon: "logos:redis",
    preset: "cache",
    x: 940,
    y: 60,
    config: {},
  },
  {
    id: "db",
    label: "PostgreSQL",
    note: "single writer",
    icon: "logos:postgresql",
    preset: "database",
    x: 940,
    y: 248,
    config: { capacity: 300, buffer: 1000 },
  },
];

export const sceneEdges = [
  { id: "e1", source: "client", target: "cdn" },
  { id: "e2", source: "cdn", target: "lb" },
  { id: "e3", source: "lb", target: "api-1" },
  { id: "e4", source: "lb", target: "api-2" },
  { id: "e5", source: "api-1", target: "redis" },
  { id: "e6", source: "api-2", target: "redis" },
  { id: "e7", source: "redis", target: "db" },
];

export type Overrides = Record<string, NodeOverrides>;

export const nodeById = new Map(sceneNodes.map((node) => [node.id, node]));

export function buildScene(overrides: Overrides = {}): {
  graph: SimGraph;
  order: string[];
} {
  const input: GraphInput = {
    nodes: sceneNodes.map(({ id, preset, config }) => ({
      id,
      preset,
      overrides: { ...config, ...overrides[id] },
    })),
    edges: sceneEdges.map((edge) => ({ ...edge, mode: "sync" })),
  };
  const graph = resolveGraph(input);
  const ordered = orderGraph(graph);
  if (!ordered.ok) throw new Error(ordered.error);
  return { graph, order: ordered.order };
}

// The whole run, one frame per simulated second.
export function recordRun(
  overrides: Overrides,
  profile: LoadProfile,
  seconds: number,
) {
  const { graph, order } = buildScene(overrides);
  let state = createState();
  const frames: Frame[] = [];
  while (frames.length < seconds) {
    const result = step(
      graph,
      order,
      state,
      loadFactorAt(profile, state.tick),
    );
    state = result.state;
    if (state.tick % 10 === 0) frames.push(result.frame);
  }
  return { graph, frames };
}

export type Health = "idle" | "flowing" | "strained" | "failing";

export function healthOf(frame: NodeFrame | undefined): Health {
  if (!frame || frame.offered < 0.5) return "idle";
  if (frame.dropped >= 0.5 || frame.timedOut >= 0.5) return "failing";
  return frame.utilization >= 0.7 || frame.queue >= 1 ? "strained" : "flowing";
}

export const healthColor: Record<Health, string> = {
  idle: "var(--muted-foreground)",
  flowing: "var(--water)",
  strained: "var(--strain)",
  failing: "var(--fault)",
};

// Lines and fills may be brighter than text.
export const healthLine: Record<Health, string> = {
  ...healthColor,
  strained: "var(--strain-line)",
};

export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
