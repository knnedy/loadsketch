import type { Edge, Node } from "@xyflow/react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { orderGraph } from "@/lib/simulation/graph";
import { loadFactorAt, type LoadProfile } from "@/lib/simulation/load-profile";
import {
  resolveGraph,
  type NodeOverrides,
  type PresetKey,
} from "@/lib/simulation/presets";
import { createState, step } from "@/lib/simulation/step";
import { summarizeRun, type RunSummary } from "@/lib/simulation/summary";
import type { Frame, NodeFrame, SimNode } from "@/lib/simulation/types";

export const SECONDS = 300;

export type Kind =
  | "traffic"
  | "network"
  | "compute"
  | "data"
  | "cache"
  | "queue";

export type Part = {
  label: string;
  icon: string;
  kind: Kind;
  preset: PresetKey;
  config: NodeOverrides;
};
export type PartNode = Node<Part, "part">;
export type LinkEdge = Edge<{ share: number }, "link">;

const part = (
  label: string,
  icon: string,
  kind: Kind,
  preset: PresetKey,
  config: NodeOverrides = {},
): Part => ({ label, icon, kind, preset, config });

// What the preview can add. The real app keeps its full catalog.
export const palette: Part[] = [
  part("Clients", "lucide:users", "traffic", "client", { rps: 500 }),
  part("Nginx", "logos:nginx", "network", "loadBalancer"),
  part("Node.js server", "logos:nodejs-icon", "compute", "compute"),
  part("PostgreSQL", "logos:postgresql", "data", "database"),
  part("Redis", "logos:redis", "cache", "cache"),
  part("RabbitMQ", "logos:rabbitmq-icon", "queue", "queue"),
];

// Column and row of each component. Rows are half steps from the top.
export const sceneParts: { id: string; at: [number, number]; part: Part }[] = [
  {
    id: "client",
    at: [0, 0.5],
    part: part("Clients", "lucide:users", "traffic", "client", { rps: 2500 }),
  },
  {
    id: "cdn",
    at: [1, 0.5],
    part: part("Cloudflare", "logos:cloudflare-icon", "network", "cache", {
      capacity: 20000,
      hitRatio: 0.6,
    }),
  },
  {
    id: "api",
    at: [2, 0.5],
    part: part("API server", "logos:nodejs-icon", "compute", "compute", {
      capacity: 3400,
    }),
  },
  {
    id: "redis",
    at: [3, 0],
    part: part("Redis", "logos:redis", "cache", "cache"),
  },
  {
    id: "db",
    at: [4, 0],
    part: part("PostgreSQL", "logos:postgresql", "data", "database", {
      capacity: 300,
      buffer: 1000,
    }),
  },
  {
    id: "orders",
    at: [3, 1],
    part: part("RabbitMQ", "logos:rabbitmq-icon", "queue", "queue", {
      capacity: 250,
    }),
  },
  {
    id: "worker",
    at: [4, 1],
    part: part("Order worker", "logos:nodejs-icon", "compute", "compute", {
      capacity: 300,
    }),
  },
];

const link = (source: string, target: string, share = 1): LinkEdge => ({
  id: `${source}>${target}`,
  type: "link",
  source,
  target,
  data: { share },
});

export const sceneLinks: LinkEdge[] = [
  link("client", "cdn"),
  link("cdn", "api"),
  link("api", "redis"),
  link("redis", "db"),
  // One request in ten places an order.
  link("api", "orders", 0.1),
  link("orders", "worker"),
];

export interface RunInput {
  parts: { id: string; preset: PresetKey; config: NodeOverrides }[];
  links: { id: string; source: string; target: string; share: number }[];
}

export const inputOf = (nodes: PartNode[], edges: LinkEdge[]): RunInput => ({
  parts: nodes.map(({ id, data: { preset, config } }) => ({
    id,
    preset,
    config,
  })),
  links: edges.map(({ id, source, target, data }) => ({
    id,
    source,
    target,
    share: data?.share ?? 1,
  })),
});

export interface Run {
  configs: SimNode[];
  frames: Frame[];
  summary: RunSummary | null;
  // Why the engine can't run this diagram.
  problem: string | null;
}

// The whole run, one frame per simulated second.
export function recordRun(input: RunInput, profile: LoadProfile): Run {
  const isQueue = new Set(
    input.parts.filter((p) => p.preset === "queue").map((p) => p.id),
  );
  const graph = resolveGraph({
    nodes: input.parts.map(({ id, preset, config }) => ({
      id,
      preset,
      overrides: config,
    })),
    edges: input.links.map((edge) => ({
      ...edge,
      mode: isQueue.has(edge.target) ? "async" : "sync",
    })),
  });
  const ordered = orderGraph(graph);
  if (!ordered.ok) {
    return {
      configs: graph.nodes,
      frames: [],
      summary: null,
      problem: ordered.error,
    };
  }
  let state = createState();
  const frames: Frame[] = [];
  while (frames.length < SECONDS) {
    const load = loadFactorAt(profile, state.tick);
    const result = step(graph, ordered.order, state, load);
    state = result.state;
    if (state.tick % 10 === 0) frames.push(result.frame);
  }
  return {
    configs: graph.nodes,
    frames,
    summary: summarizeRun(frames, graph),
    problem: null,
  };
}

// Rounds up to a value people would type: 612 becomes 650.
export function roundUp(value: number) {
  const unit = 10 ** Math.floor(Math.log10(value)) / 2;
  return Math.max(10, Math.ceil(value / unit) * unit);
}

// A capacity at which this component stops losing requests, checked by
// running the engine again. Null when no capacity in range does it.
export function findCapacity(
  id: string,
  input: RunInput,
  profile: LoadProfile,
): number | null {
  const works = (capacity: number) => {
    const { summary } = recordRun(
      {
        ...input,
        parts: input.parts.map((p) =>
          p.id === id ? { ...p, config: { ...p.config, capacity } } : p,
        ),
      },
      profile,
    );
    return summary?.nodes.find((n) => n.id === id)?.firstRefusedAt === null;
  };
  const { configs } = recordRun(input, profile);
  const start = configs.find((n) => n.id === id)!.capacity;
  let low = start;
  let high = start;
  do high *= 2;
  while (!works(high) && high < start * 64);
  if (high >= start * 64) return null;
  while (high - low > start * 0.02) {
    const middle = (low + high) / 2;
    if (works(middle)) high = middle;
    else low = middle;
  }
  return roundUp(high);
}

export type Health = "idle" | "fine" | "warm" | "hot";

export function healthOf(frame: NodeFrame | undefined): Health {
  if (!frame || frame.offered < 0.5) return "idle";
  if (frame.dropped >= 0.5 || frame.timedOut >= 0.5) return "hot";
  return frame.queue >= 1 || frame.utilization >= 0.85 ? "warm" : "fine";
}

export interface Reading {
  health: Health;
  // Share of capacity in use. Traffic sources have none.
  load: number | null;
  rate: string;
  // The one thing worth saying about this component right now.
  value: string;
}

export function readingOf(
  preset: PresetKey,
  now: NodeFrame | undefined,
): Reading {
  const health = healthOf(now);
  const rate = `${formatRateCompact(now?.offered ?? 0)}/s`;
  if (preset === "client") return { health, load: null, rate, value: rate };
  const load = Math.min(1, now?.utilization ?? 0);
  const value = !now
    ? ""
    : health === "hot"
      ? `Losing ${formatRateCompact(now.dropped + now.timedOut)}/s`
      : now.queue >= 1
        ? `${formatRateCompact(now.queue)} waiting`
        : `${Math.round(load * 100)}%`;
  return { health, load, rate, value };
}

export interface Verdict {
  tone: "good" | "bad" | "none";
  text: string;
  detail: string;
  at: { id: string; second: number } | null;
}

export function verdictOf(run: Run, labels: Map<string, string>): Verdict {
  if (!run.summary) {
    const text = run.problem ?? "Nothing to run yet.";
    return { tone: "none", text, detail: "", at: null };
  }
  const first = run.summary.nodes
    .filter((node) => node.firstRefusedAt !== null)
    .sort((a, b) => a.firstRefusedAt! - b.firstRefusedAt!)[0];
  if (!first) {
    return {
      tone: "good",
      text: "Everything keeps up",
      detail: "No requests lost",
      at: null,
    };
  }
  const second = Math.max(1, Math.ceil(first.firstRefusedAt!));
  return {
    tone: "bad",
    text: `${labels.get(first.id)} runs out of room at ${clock(second)}`,
    detail: `${formatRateCompact(run.summary.dropped + run.summary.lost)} requests lost`,
    at: { id: first.id, second },
  };
}

export const spikeOf = (factor: number): LoadProfile => ({
  kind: "spike",
  startS: 60,
  durationS: 120,
  factor,
});

export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
