import { cardOf, lookOf, nameOf, type Kind } from "./kinds";
import type { AppEdge, AppNode } from "./types";
import type { TopologyGroupData, TopologyNodeData } from "./types";

export interface PreviewNode {
  x: number;
  y: number;
  width: number;
  height: number;
  kind: "component" | "group";
  icon?: string;
  tint?: Kind;
  color?: string;
  ink?: string;
  // Only for a picture large enough to read.
  name?: string;
  type?: string;
}

export interface PreviewEdge {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  axis: "x" | "y";
  dashed: boolean;
}

export interface ProjectPreview {
  bounds: { x: number; y: number; width: number; height: number };
  nodes: PreviewNode[];
  edges: PreviewEdge[];
  componentCount: number;
  connectionCount: number;
}

const GROUP = { width: 320, height: 220 };

// Notes carry text, which a thumbnail can't show, so they are left out.
function kindOf(node: AppNode): PreviewNode["kind"] | null {
  if (node.type === "component") return "component";
  if (node.type === "group-container") return "group";
  return null;
}

function numberOrUndefined(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function connect(from: PreviewNode, to: PreviewNode) {
  const fromMidY = from.y + from.height / 2;
  const toMidY = to.y + to.height / 2;

  if (to.x >= from.x + from.width) {
    return {
      axis: "x" as const,
      x1: from.x + from.width,
      y1: fromMidY,
      x2: to.x,
      y2: toMidY,
    };
  }
  if (to.x + to.width <= from.x) {
    return {
      axis: "x" as const,
      x1: from.x,
      y1: fromMidY,
      x2: to.x + to.width,
      y2: toMidY,
    };
  }

  const fromMidX = from.x + from.width / 2;
  const toMidX = to.x + to.width / 2;
  return to.y >= from.y
    ? {
        axis: "y" as const,
        x1: fromMidX,
        y1: from.y + from.height,
        x2: toMidX,
        y2: to.y,
      }
    : {
        axis: "y" as const,
        x1: fromMidX,
        y1: from.y,
        x2: toMidX,
        y2: to.y + to.height,
      };
}

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

export function formatPreviewCounts(preview: ProjectPreview | null): string {
  if (!preview || preview.componentCount === 0) return "No components";
  return `${plural(preview.componentCount, "component")} · ${plural(
    preview.connectionCount,
    "connection",
  )}`;
}

// Reduces a stored topology to the few numbers a card thumbnail needs, so
// the client never receives the full jsonb.
export function buildProjectPreview(
  nodes: AppNode[],
  edges: AppEdge[],
  { named = false } = {},
): ProjectPreview | null {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const placed = new Map<string, PreviewNode>();

  for (const node of nodes) {
    const kind = kindOf(node);
    const x = numberOrUndefined(node.position?.x);
    const y = numberOrUndefined(node.position?.y);
    if (!kind || x === undefined || y === undefined) continue;

    // Children of a group store positions relative to it.
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    const look =
      kind === "component" ? lookOf(node.data as TopologyNodeData) : null;
    const fallback = look ? cardOf(look.preset) : GROUP;

    placed.set(node.id, {
      kind,
      x: x + (parent?.position?.x ?? 0),
      y: y + (parent?.position?.y ?? 0),
      width:
        numberOrUndefined(node.measured?.width) ??
        numberOrUndefined(node.width) ??
        numberOrUndefined(node.style?.width) ??
        fallback.width,
      height:
        numberOrUndefined(node.measured?.height) ??
        numberOrUndefined(node.height) ??
        numberOrUndefined(node.style?.height) ??
        fallback.height,
      ...(look
        ? { icon: look.icon, tint: look.kind }
        : { color: (node.data as TopologyGroupData).color, ink: (node.data as TopologyGroupData).ink }),
      ...(named && { name: nameOf(node), type: look?.type }),
    });
  }

  const previewNodes = [...placed.values()];
  if (previewNodes.length === 0) return null;

  const previewEdges: PreviewEdge[] = [];
  for (const edge of edges) {
    const from = placed.get(edge.source);
    const to = placed.get(edge.target);
    if (!from || !to) continue;
    previewEdges.push({
      ...connect(from, to),
      dashed: edge.data?.style === "async",
    });
  }

  const minX = Math.min(...previewNodes.map((n) => n.x));
  const minY = Math.min(...previewNodes.map((n) => n.y));
  const maxX = Math.max(...previewNodes.map((n) => n.x + n.width));
  const maxY = Math.max(...previewNodes.map((n) => n.y + n.height));

  return {
    bounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
    nodes: previewNodes,
    edges: previewEdges,
    componentCount: previewNodes.filter((n) => n.kind === "component").length,
    connectionCount: previewEdges.length,
  };
}

// Named products say more about a diagram than plain shapes.
export function logosOf({ nodes }: ProjectPreview, most: number) {
  const icons = new Set(nodes.flatMap(({ icon }) => icon ?? []));
  return [...icons].filter((icon) => !icon.startsWith("lucide:")).slice(0, most);
}
