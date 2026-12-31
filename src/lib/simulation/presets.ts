import { SCALING } from "./autoscale";
import { COPIES, mostUseful, usualReading } from "./copies";
import { CHECKS } from "./health";
import { finishes } from "./hold";
import type { EdgeMode, Fanout, SimEdge, SimGraph, SimNode } from "./types";

export type PresetKey =
  | "client"
  | "cache"
  | "loadBalancer"
  | "gateway"
  | "compute"
  | "database"
  | "queue"
  | "external";

type Behaviour = Omit<
  SimNode,
  "id" | "atOnce" | "power" | "chosen" | keyof typeof SCALING | keyof typeof CHECKS | keyof typeof COPIES
> &
  Partial<typeof CHECKS>;

export type NodeOverrides = Partial<Omit<SimNode, "id" | "role" | "power" | "chosen">>;

export interface NodeInput {
  id: string;
  preset: PresetKey;
  // What this kind of component does unless someone changes it.
  defaults?: NodeOverrides;
  overrides?: NodeOverrides;
}

export interface EdgeInput {
  id: string;
  source: string;
  target: string;
  mode: EdgeMode;
  share?: number;
  retries?: number;
  retryLimit?: number;
  backoffMs?: number;
  timeoutMs?: number;
  breakerThreshold?: number;
  breakerCooldownMs?: number;
}

export interface GraphInput {
  nodes: NodeInput[];
  edges: EdgeInput[];
}

const MAX_RATE = 1_000_000_000;
const MAX_LATENCY_MS = 600_000;
const MAX_INSTANCES = 10_000;

const RANGES = {
  capacity: { min: 1, max: MAX_RATE },
  instances: { min: 1, max: MAX_INSTANCES },
  buffer: { min: 0, max: MAX_RATE },
  hitRatio: { min: 0, max: 1 },
  latencyMs: { min: 0, max: MAX_LATENCY_MS },
  failRate: { min: 0, max: 1 },
  rps: { min: 0, max: MAX_RATE },
  timeoutMs: { min: 0, max: 60_000 },
  atOnce: { min: 0, max: 1_000_000 },
  rateLimit: { min: 0, max: MAX_RATE },
  rateBurst: { min: 0, max: MAX_RATE },
  maxInstances: { min: 0, max: MAX_INSTANCES },
  targetBusy: { min: 0.1, max: 1 },
  startupS: { min: 0, max: 600 },
  quietS: { min: 0, max: 3600 },
  noticeS: { min: 0, max: 600 },
  returnS: { min: 0, max: 600 },
  items: { min: 0, max: MAX_RATE },
  reading: { min: 0, max: 1 },
  partitions: { min: 0, max: MAX_INSTANCES },
  share: { min: 0, max: 1 },
  retries: { min: 0, max: 5 },
  retryLimit: { min: 0, max: 1 },
  backoffMs: { min: 0, max: 5000 },
  patienceMs: { min: 0, max: 600_000 },
  // A smoothed failure share never quite reaches 1, so the threshold stops
  // short of it.
  breakerThreshold: { min: 0, max: 0.95 },
  breakerCooldownMs: { min: 100, max: 60_000 },
} as const;

const NUMERIC_KEYS = [
  "capacity",
  "instances",
  "buffer",
  "hitRatio",
  "latencyMs",
  "failRate",
  "rps",
  "timeoutMs",
  "atOnce",
  "rateLimit",
  "rateBurst",
  "maxInstances",
  "targetBusy",
  "startupS",
  "quietS",
  "noticeS",
  "returnS",
  "items",
  "reading",
  "partitions",
] as const;

const WHOLE = new Set<string>(["instances", "maxInstances", "atOnce", "items", "partitions"]);

export const EDGE_DEFAULTS = {
  share: 1,
  retries: 0,
  retryLimit: 0,
  backoffMs: 100,
  // As long as Heroku waits before it answers for a server that doesn't.
  timeoutMs: 30_000,
  breakerThreshold: 0,
  breakerCooldownMs: 5000,
} as const;

export const PRESETS: Record<PresetKey, Behaviour> = {
  client: {
    role: "source",
    capacity: Infinity,
    instances: 1,
    buffer: 0,
    hitRatio: 0,
    fanout: "all",
    latencyMs: 0,
    failRate: 0,
    rps: 100,
    timeoutMs: 0,
    rateLimit: 0,
    rateBurst: 0,
    passesOn: false,
    items: 0,
  },
  cache: {
    role: "service",
    capacity: 5000,
    instances: 1,
    buffer: 0,
    hitRatio: 0.8,
    fanout: "all",
    latencyMs: 10,
    failRate: 0,
    rps: 0,
    timeoutMs: 0,
    rateLimit: 0,
    rateBurst: 0,
    passesOn: true,
    items: 10_000,
  },
  loadBalancer: {
    role: "service",
    capacity: 20000,
    instances: 1,
    buffer: 0,
    hitRatio: 0,
    fanout: "split",
    takesOver: true,
    latencyMs: 1,
    failRate: 0,
    rps: 0,
    timeoutMs: 0,
    rateLimit: 0,
    rateBurst: 0,
    passesOn: false,
    items: 0,
  },
  gateway: {
    role: "service",
    capacity: 10000,
    instances: 1,
    buffer: 0,
    hitRatio: 0,
    fanout: "all",
    latencyMs: 2,
    failRate: 0,
    rps: 0,
    timeoutMs: 0,
    rateLimit: 0,
    rateBurst: 0,
    passesOn: false,
    items: 0,
  },
  compute: {
    role: "service",
    capacity: 1000,
    instances: 1,
    buffer: 0,
    hitRatio: 0,
    fanout: "all",
    latencyMs: 20,
    failRate: 0,
    rps: 0,
    timeoutMs: 0,
    rateLimit: 0,
    rateBurst: 0,
    passesOn: false,
    items: 0,
  },
  database: {
    role: "service",
    capacity: 2000,
    instances: 1,
    buffer: 200,
    hitRatio: 0,
    fanout: "all",
    latencyMs: 5,
    failRate: 0,
    rps: 0,
    timeoutMs: 0,
    rateLimit: 0,
    rateBurst: 0,
    passesOn: false,
    items: 0,
  },
  queue: {
    role: "queue",
    capacity: 5000,
    instances: 1,
    buffer: 10000,
    hitRatio: 0,
    fanout: "all",
    latencyMs: 0,
    failRate: 0,
    rps: 0,
    timeoutMs: 0,
    rateLimit: 0,
    rateBurst: 0,
    passesOn: false,
    items: 0,
  },
  external: {
    role: "service",
    capacity: Infinity,
    instances: 1,
    buffer: 0,
    hitRatio: 0,
    fanout: "all",
    latencyMs: 200,
    failRate: 0,
    rps: 0,
    timeoutMs: 0,
    rateLimit: 0,
    rateBurst: 0,
    passesOn: false,
    items: 0,
  },
};

function bounded(
  value: unknown,
  range: { min: number; max: number },
): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return Math.min(range.max, Math.max(range.min, value));
}

export function sanitizeOverrides(raw: Record<string, unknown>): NodeOverrides {
  const clean: NodeOverrides = {};

  for (const key of NUMERIC_KEYS) {
    const value = bounded(raw[key], RANGES[key]);
    if (value === undefined) continue;
    clean[key] = WHOLE.has(key) ? Math.round(value) : value;
  }

  if (raw.fanout === "all" || raw.fanout === "split") {
    clean.fanout = raw.fanout as Fanout;
  }
  if (typeof raw.passesOn === "boolean") clean.passesOn = raw.passesOn;
  if (typeof raw.takesOver === "boolean") clean.takesOver = raw.takesOver;

  return clean;
}

export function sanitizeShare(value: unknown): number | undefined {
  return bounded(value, RANGES.share);
}

export function sanitizeRetries(value: unknown): number | undefined {
  const clamped = bounded(value, RANGES.retries);
  return clamped === undefined ? undefined : Math.round(clamped);
}

export function sanitizeRetryLimit(value: unknown): number | undefined {
  return bounded(value, RANGES.retryLimit);
}

export function sanitizeBackoff(value: unknown): number | undefined {
  return bounded(value, RANGES.backoffMs);
}

export function sanitizePatience(value: unknown): number | undefined {
  return bounded(value, RANGES.patienceMs);
}

export function sanitizeBreakerThreshold(value: unknown): number | undefined {
  return bounded(value, RANGES.breakerThreshold);
}

export function sanitizeBreakerCooldown(value: unknown): number | undefined {
  return bounded(value, RANGES.breakerCooldownMs);
}

export function resolveNode(input: NodeInput): SimNode {
  const base = { ...SCALING, ...CHECKS, ...COPIES, atOnce: 0, ...PRESETS[input.preset], ...input.defaults };
  const overrides = sanitizeOverrides(input.overrides ?? {});
  const node = { ...base, ...overrides, id: input.id };
  // Only what it runs at once limits it, so a speed set beside that is left out.
  const byPlaces = base.atOnce > 0 && base.capacity === Infinity;
  if (byPlaces && overrides.atOnce) node.capacity = Infinity;
  // Unless someone sets it, a bigger server also holds more. A slower one doesn't.
  if (overrides.atOnce === undefined && base.atOnce > 0 && Number.isFinite(node.capacity)) {
    const needs = byPlaces
      ? (node.capacity * node.latencyMs) / 1000
      : (base.atOnce * node.capacity) / base.capacity;
    node.atOnce = Math.max(base.atOnce, Math.ceil(needs));
  }
  return {
    ...node,
    chosen: overrides.atOnce !== undefined,
    power: node.capacity,
    capacity: finishes(node.capacity, node),
  };
}

export function resolveEdge(input: EdgeInput): SimEdge {
  return {
    id: input.id,
    source: input.source,
    target: input.target,
    mode: input.mode === "async" ? "async" : "sync",
    share: sanitizeShare(input.share) ?? EDGE_DEFAULTS.share,
    retries: sanitizeRetries(input.retries) ?? EDGE_DEFAULTS.retries,
    retryLimit: sanitizeRetryLimit(input.retryLimit) ?? EDGE_DEFAULTS.retryLimit,
    backoffMs: sanitizeBackoff(input.backoffMs) ?? EDGE_DEFAULTS.backoffMs,
    timeoutMs: sanitizePatience(input.timeoutMs) ?? EDGE_DEFAULTS.timeoutMs,
    breakerThreshold:
      sanitizeBreakerThreshold(input.breakerThreshold) ??
      EDGE_DEFAULTS.breakerThreshold,
    breakerCooldownMs:
      sanitizeBreakerCooldown(input.breakerCooldownMs) ??
      EDGE_DEFAULTS.breakerCooldownMs,
  };
}

export function resolveGraph(input: GraphInput): SimGraph {
  const graph = { nodes: input.nodes.map(resolveNode), edges: input.edges.map(resolveEdge) };
  const reading = usualReading(graph);
  const split = new Set(graph.nodes.filter(({ partitions }) => partitions > 0).map(({ id }) => id));
  const queued = new Set(graph.edges.filter(({ source }) => split.has(source)).map(({ target }) => target));
  return { ...graph, nodes: graph.nodes.map((node) => ({
      ...node,
      reading: reading.get(node.id)!,
      useful: queued.has(node.id) ? mostUseful(node.id, graph) : Infinity,
    })) };
}
