import { componentCatalog } from "@/lib/catalog/components";
import { GROUP_COLORS, inkOf, NOTE_COLOR } from "@/lib/catalog/colors";
import {
  sanitizeBackoff,
  sanitizePatience,
  sanitizeBreakerCooldown,
  sanitizeBreakerThreshold,
  sanitizeOverrides,
  sanitizeRetries,
  sanitizeRetryLimit,
  sanitizeShare,
} from "@/lib/simulation/presets";
import {
  sanitizeRunSettings,
  type RunSettings,
} from "@/lib/simulation/run-settings";
import { cardSize, makeRoom } from "./card-size";
import { isPart } from "./kinds";
import {
  MAX_COORDINATE,
  MAX_EDGES,
  MAX_ID_LENGTH,
  MAX_LABEL_LENGTH,
  MAX_NODES,
  MAX_NOTE_LENGTH,
  MAX_SAVE_BYTES,
  MAX_SIZE,
} from "./limits";
import type {
  AppEdge,
  AppNode,
  EdgeDirection,
  TopologyEdgeData,
  TopologyNodeData,
} from "./types";

export const TOPOLOGY_FILE_VERSION = 1;

type Raw = Record<string, unknown>;

const NODE_TYPES = new Set(["component", "group-container", "note"]);
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const catalogById = new Map(componentCatalog.map((item) => [item.id, item]));

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Runtime-only fields React Flow re-derives; keeping them out of stored and
// exported data avoids stale selection and measurements on load.
function stripTransient<T extends object>(item: T): T {
  const { selected, dragging, measured, resizing, ...rest } = item as T & {
    selected?: boolean;
    dragging?: boolean;
    measured?: unknown;
    resizing?: boolean;
  };
  return rest as T;
}

// Ids become object keys in the engine, so names every object already has,
// like "constructor", are refused.
function isId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_ID_LENGTH &&
    !(value in Object.prototype)
  );
}

function defined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as Partial<T>;
}

function label(value: unknown, fallback: string): string {
  return typeof value === "string"
    ? value.slice(0, MAX_LABEL_LENGTH)
    : fallback;
}

function color(value: unknown, fallback: string): string {
  return typeof value === "string" && HEX_COLOR.test(value) ? value : fallback;
}

function ink(value: unknown): { ink?: string } {
  const id = inkOf(value);
  return id === "matching" ? {} : { ink: id };
}

const design = ({ design: mark }: Raw) =>
  Number.isInteger(mark) && Number(mark) > 0 && Number(mark) <= MAX_NODES ? { design: Number(mark) } : {};

const TEMPLATE_ID = /^[a-z0-9-]{1,40}$/;
const MOST_TRIES = 10;
function tries({ tries: id, tried }: Raw): { tries?: string; tried?: number[] } {
  const all = Array.from({ length: MOST_TRIES }, (_, i) => i);
  const done = Array.isArray(tried) ? all.filter((i) => tried.includes(i)) : [];
  return {
    ...(typeof id === "string" && TEMPLATE_ID.test(id) && { tries: id }),
    ...(done.length > 0 && { tried: done }),
  };
}

function coordinate(value: unknown): number {
  return Math.min(MAX_COORDINATE, Math.max(-MAX_COORDINATE, Number(value)));
}

function size(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.min(value, MAX_SIZE)
    : undefined;
}

// Invalid overrides are dropped so the component falls back to its preset,
// and valid ones are clamped to the engine's ranges.
function cleanNodeData(type: string, data: Raw): Raw {
  if (type === "group-container") {
    return { label: label(data.label, "Group"), color: color(data.color, GROUP_COLORS[0]), ...ink(data.ink) };
  }
  if (type === "note") {
    const text = typeof data.text === "string" ? data.text : "";
    if (text.length > MAX_NOTE_LENGTH) {
      throw new Error(
        `A note is too long. The limit is ${MAX_NOTE_LENGTH.toLocaleString("en")} characters.`,
      );
    }
    return { text, color: color(data.color, NOTE_COLOR), ...ink(data.ink), ...tries(data), ...design(data) };
  }
  const item = catalogById.get(String(data.componentId));
  if (!item) throw new Error(`Unknown component: ${String(data.componentId)}.`);
  return {
    componentId: item.id,
    label: label(data.label, item.label),
    category: item.category,
    ...sanitizeOverrides(data),
    ...(item.category === "client" && design(data)),
  };
}

// Builds a new object from known fields, so nothing else is ever stored.
function cleanNode(node: Raw): AppNode {
  const type = String(node.type);
  const position = node.position as Raw;
  const data = cleanNodeData(type, node.data as Raw);
  const style = isRecord(node.style)
    ? defined({ width: size(node.style.width), height: size(node.style.height) })
    : {};
  return {
    id: node.id,
    type,
    position: { x: coordinate(position.x), y: coordinate(position.y) },
    // Which size of card the distances were made for. See `card-size.ts`.
    ...(type === "component"
      ? cardSize(data as unknown as TopologyNodeData)
      : defined({ width: size(node.width), height: size(node.height) })),
    ...(Object.keys(style).length > 0 ? { style } : {}),
    ...(node.parentId ? { parentId: node.parentId } : {}),
    ...(type === "group-container" ? { zIndex: -1 } : {}),
    data,
  } as AppNode;
}

function cleanEdgeData(data: Raw): TopologyEdgeData {
  const direction: EdgeDirection =
    data.direction === "bidirectional" || data.direction === "none"
      ? data.direction
      : "forward";
  return {
    style: data.style === "async" ? "async" : "sync",
    direction,
    ...defined({
      label: typeof data.label === "string" ? label(data.label, "") : undefined,
      share: sanitizeShare(data.share),
      retries: sanitizeRetries(data.retries),
      retryLimit: sanitizeRetryLimit(data.retryLimit),
      backoffMs: sanitizeBackoff(data.backoffMs),
      timeoutMs: sanitizePatience(data.timeoutMs),
      breakerThreshold: sanitizeBreakerThreshold(data.breakerThreshold),
      breakerCooldownMs: sanitizeBreakerCooldown(data.breakerCooldownMs),
    }),
  };
}

function cleanEdge(edge: Raw): AppEdge {
  const data = cleanEdgeData(isRecord(edge.data) ? edge.data : {});
  const handle = (value: unknown) => (isId(value) ? value : undefined);
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    type: "component",
    ...defined({
      sourceHandle: handle(edge.sourceHandle),
      targetHandle: handle(edge.targetHandle),
    }),
    data,
  } as AppEdge;
}

export function serializeTopology(
  nodes: AppNode[],
  edges: AppEdge[],
  run?: RunSettings,
): string {
  return JSON.stringify(
    {
      version: TOPOLOGY_FILE_VERSION,
      nodes: nodes.map((node) => ({
        ...stripTransient(node),
        ...(isPart(node) && cardSize(node.data)),
      })),
      edges: edges.map(stripTransient),
      ...(run ? { run } : {}),
    },
    null,
    2,
  );
}

// Shared by JSON import and every server action that stores a diagram.
export function validateTopology(raw: unknown): {
  nodes: AppNode[];
  edges: AppEdge[];
} {
  if (
    !isRecord(raw) ||
    !Array.isArray(raw.nodes) ||
    !Array.isArray(raw.edges)
  ) {
    throw new Error("This doesn't look like a Surgescape diagram.");
  }
  if (raw.version !== undefined && raw.version !== TOPOLOGY_FILE_VERSION) {
    throw new Error(`Unsupported diagram version: ${String(raw.version)}.`);
  }
  if (raw.nodes.length > MAX_NODES || raw.edges.length > MAX_EDGES) {
    throw new Error("This diagram is too large.");
  }

  const nodeIds = new Set<string>();

  for (const node of raw.nodes) {
    if (
      !isRecord(node) ||
      !isId(node.id) ||
      typeof node.type !== "string" ||
      !NODE_TYPES.has(node.type) ||
      !isRecord(node.position) ||
      !Number.isFinite(node.position.x) ||
      !Number.isFinite(node.position.y) ||
      !isRecord(node.data)
    ) {
      throw new Error("The diagram contains a malformed node.");
    }
    if (nodeIds.has(node.id)) {
      throw new Error(`Duplicate node id: ${node.id}.`);
    }
    nodeIds.add(node.id);
  }

  const groupIds = new Set(
    raw.nodes
      .filter((n) => (n as AppNode).type === "group-container")
      .map((n) => (n as AppNode).id),
  );
  for (const node of raw.nodes as AppNode[]) {
    if (node.parentId && node.type === "group-container") {
      throw new Error(`Group ${node.id} is inside another group.`);
    }
    if (node.parentId && !groupIds.has(node.parentId)) {
      throw new Error(`Node ${node.id} references a missing group.`);
    }
  }

  const edgeIds = new Set<string>();
  for (const edge of raw.edges) {
    if (
      !isRecord(edge) ||
      !isId(edge.id) ||
      typeof edge.source !== "string" ||
      typeof edge.target !== "string"
    ) {
      throw new Error("The diagram contains a malformed edge.");
    }
    if (edgeIds.has(edge.id)) {
      throw new Error(`Duplicate edge id: ${edge.id}.`);
    }
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      throw new Error(`Edge ${edge.id} points to a missing node.`);
    }
    edgeIds.add(edge.id);
  }

  // React Flow requires parents to precede their children.
  const nodes = (raw.nodes as Raw[])
    .map(cleanNode)
    .sort((a, b) => (a.parentId ? 1 : 0) - (b.parentId ? 1 : 0));
  const edges = (raw.edges as Raw[]).map(cleanEdge);

  return { nodes, edges };
}

// Runs before a diagram is sent, so one that can never be stored is reported
// with a reason instead of failing on the server.
export function prepareSave(
  nodes: AppNode[],
  edges: AppEdge[],
):
  | { ok: true; topology: { nodes: AppNode[]; edges: AppEdge[] } }
  | { ok: false; message: string } {
  try {
    const topology = validateTopology({ nodes, edges });
    const bytes = new TextEncoder().encode(JSON.stringify(topology)).length;
    if (bytes <= MAX_SAVE_BYTES) return { ok: true, topology };
    return {
      ok: false,
      message:
        "This diagram is too large to save. Shorten its notes or remove some components.",
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Can't be saved.",
    };
  }
}

export function parseTopology(text: string) {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("This file isn't valid JSON.");
  }
  const topology = validateTopology(raw);
  const ids = new Set(topology.nodes.map((node) => node.id));
  return {
    ...topology,
    nodes: makeRoom(topology.nodes, (raw as Raw).nodes),
    run: sanitizeRunSettings(isRecord(raw) ? raw.run : undefined, ids),
  };
}
