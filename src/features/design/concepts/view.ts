import type { Frame, SimGraph } from "@/lib/simulation/types";
import type { MachineKind } from "../machines";
import { machineOf } from "../reading";
import { healthOf, nodeById, sceneEdges, slotsOf } from "../scene";

export type Point = [number, number];
export type Rgb = [number, number, number];

// What a concept draws. Values glide toward the engine's latest frame, so
// steps in the data look like movement instead of jumps.
export interface NodeView {
  kind: MachineKind;
  load: number;
  // Share of the waiting line in use, 0 when there is no line.
  waiting: number;
  buffer: number;
  capacity: number;
  slots: number;
  hit: number;
  // Traffic on a square-root scale, so small and large rates both show.
  level: number;
  loss: number;
  warm: number;
  hot: number;
  phase: number;
}

export interface EdgeView {
  level: number;
  refused: number;
  phase: number;
}

export interface View {
  nodes: Record<string, NodeView>;
  edges: Record<string, EdgeView>;
}

const PEAK_RATE = 8000;
const levelOf = (rate: number) => Math.min(1, Math.sqrt(rate / PEAK_RATE));

export function targetOf(graph: SimGraph, frame: Frame | undefined): View {
  const view: View = { nodes: {}, edges: {} };
  for (const config of graph.nodes) {
    const now = frame?.nodes[config.id];
    const health = healthOf(now);
    const total = config.capacity * config.instances;
    view.nodes[config.id] = {
      kind: machineOf[nodeById.get(config.id)!.preset],
      load: Math.min(1, now?.utilization ?? 0),
      waiting: config.buffer ? Math.min(1, (now?.queue ?? 0) / config.buffer) : 0,
      buffer: config.buffer,
      capacity: Number.isFinite(total) ? total : 0,
      slots: slotsOf(config),
      hit: config.hitRatio,
      level: levelOf(now?.offered ?? 0),
      loss: now ? Math.min(1, now.dropped / Math.max(1, now.offered)) : 0,
      warm: health === "warm" || health === "hot" ? 1 : 0,
      hot: health === "hot" ? 1 : 0,
      phase: 0,
    };
  }
  for (const { id } of sceneEdges) {
    const now = frame?.edges[id];
    const flow = now?.flow ?? 0;
    view.edges[id] = {
      level: levelOf(flow),
      refused: Math.min(1, (now?.rejected ?? 0) / Math.max(1, flow)),
      phase: 0,
    };
  }
  return view;
}

const GLIDE = [
  "load",
  "waiting",
  "buffer",
  "capacity",
  "slots",
  "hit",
  "level",
  "loss",
  "warm",
  "hot",
] as const;
const SETTLED = 0.002;

// Moves `view` toward `target` in place. Returns false once it has arrived.
export function glide(view: View, target: View, delta: number, clock: number) {
  const share = 1 - Math.exp(-delta * 7);
  let busy = false;
  const toward = (from: number, to: number) => {
    const gap = to - from;
    if (Math.abs(gap) <= SETTLED * Math.max(1, Math.abs(to))) return to;
    busy = true;
    return from + gap * share;
  };
  for (const [id, node] of Object.entries(view.nodes)) {
    const next = target.nodes[id];
    for (const key of GLIDE) node[key] = toward(node[key], next[key]);
    if (node.level > 0.01) node.phase += clock * (0.4 + node.level * 1.4);
  }
  for (const [id, edge] of Object.entries(view.edges)) {
    const next = target.edges[id];
    edge.level = toward(edge.level, next.level);
    edge.refused = toward(edge.refused, next.refused);
    edge.phase += clock * (0.75 + edge.level * 0.6);
  }
  return busy;
}

// A steady pseudo-random number, so every request keeps its own character.
export function noise(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Which slot fills first, second and so on, scattered but always the same.
const orders = new Map<number, number[]>();
export function scatter(count: number) {
  const known = orders.get(count);
  if (known) return known;
  const ranks: number[] = [];
  Array.from({ length: count }, (_, i) => i)
    .sort((a, b) => noise(a + 3) - noise(b + 3))
    .forEach((slot, rank) => (ranks[slot] = rank));
  orders.set(count, ranks);
  return ranks;
}

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const ink = ([r, g, b]: Rgb, alpha = 1) =>
  `rgba(${r | 0},${g | 0},${b | 0},${alpha})`;
export const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function bezier(
  [a, b, c, d]: [Point, Point, Point, Point],
  t: number,
): Point {
  const u = 1 - t;
  const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [
    w[0] * a[0] + w[1] * b[0] + w[2] * c[0] + w[3] * d[0],
    w[0] * a[1] + w[1] * b[1] + w[2] * c[1] + w[3] * d[1],
  ];
}

export interface Place {
  // Middle of the component, and the room the camera gives it up close.
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Concept {
  id: "reservoir" | "swarm" | "model";
  name: string;
  idea: string;
  legend: [string, string][];
  strengths: string;
  weakness: string;
  size: { width: number; height: number };
  places: Record<string, Place>;
  // Where the name goes: the middle of its top edge.
  labelAt: (id: string, view: View) => Point;
  // Set when the logo sits inside the component, not next to its name.
  logoAt?: Record<string, Point>;
  draw: (ctx: CanvasRenderingContext2D, view: View, seconds: number) => void;
}
