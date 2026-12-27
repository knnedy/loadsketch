import type { Edge, Node } from "@xyflow/react";
import type {
  EdgeStyle,
  TopologyEdgeData,
  TopologyGroupData,
  TopologyNodeData,
  TopologyNoteData,
} from "@/lib/topology/types";
import { componentCatalog } from "./components";
import { groupColorPalette } from "./group-colors";

const [blue, green, amber, pink, purple, cyan] = groupColorPalette;

export type TemplateConfig = Partial<
  Pick<
    TopologyNodeData,
    | "capacity"
    | "instances"
    | "buffer"
    | "hitRatio"
    | "fanout"
    | "latencyMs"
    | "failRate"
    | "rps"
    | "timeoutMs"
    | "rateLimit"
    | "rateBurst"
  >
>;

export type TemplateEdgeConfig = Partial<
  Pick<
    TopologyEdgeData,
    | "label"
    | "share"
    | "retries"
    | "backoffMs"
    | "breakerThreshold"
    | "breakerCooldownMs"
  >
>;

export interface TemplateGroup {
  id: string;
  label: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TemplateNote {
  id: string;
  text: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TemplateComponent {
  id: string;
  componentId: string;
  label?: string;
  x: number;
  y: number;
  group?: string;
  config?: TemplateConfig;
}

export interface TemplateEdge extends TemplateEdgeConfig {
  from: string;
  to: string;
  style?: EdgeStyle;
}

export interface Template {
  id: string;
  name: string;
  description: string;
  concepts: string[];
  groups: TemplateGroup[];
  notes: TemplateNote[];
  components: TemplateComponent[];
  edges: TemplateEdge[];
}

export type TemplateIds = (kind: "node" | "group" | "note") => number;

export interface BuiltTemplate {
  nodes: (
    | Node<TopologyGroupData>
    | Node<TopologyNodeData>
    | Node<TopologyNoteData>
  )[];
  edges: Edge<TopologyEdgeData>[];
}

// The templates were laid out for smaller cards, so they are spread to fit.
const SPREAD = { x: 1.2, y: 1.05 };

function spreadOut(template: Template): Template {
  const move = <T extends { x: number; y: number }>(item: T): T => ({
    ...item,
    x: item.x * SPREAD.x,
    y: item.y * SPREAD.y,
  });
  return {
    ...template,
    components: template.components.map(move),
    notes: template.notes.map(move),
    groups: template.groups.map((group) => ({
      ...move(group),
      width: group.width * SPREAD.x,
      height: group.height * SPREAD.y,
    })),
  };
}

// Templates use positions on the canvas, React Flow the ones inside a group.
// Groups come first, because it needs parents before their children.
export function buildTemplate(
  original: Template,
  nextId: TemplateIds,
  origin: { x: number; y: number },
): BuiltTemplate {
  const template = spreadOut(original);
  const ids = new Map<string, string>();
  const groupById = new Map(template.groups.map((group) => [group.id, group]));

  const groupNodes = template.groups.map((group): Node<TopologyGroupData> => {
    const id = `group-${nextId("group")}`;
    ids.set(group.id, id);
    return {
      id,
      type: "group-container",
      position: { x: origin.x + group.x, y: origin.y + group.y },
      style: { width: group.width, height: group.height },
      data: { label: group.label, color: group.color },
      zIndex: -1,
    };
  });

  const componentNodes = template.components.map(
    (item): Node<TopologyNodeData> => {
      const component = componentCatalog.find((c) => c.id === item.componentId);
      if (!component) {
        throw new Error(`Unknown component id: ${item.componentId}`);
      }

      const id = `${component.id}-${nextId("node")}`;
      ids.set(item.id, id);

      const group = item.group ? groupById.get(item.group) : undefined;
      const parentId = item.group ? ids.get(item.group) : undefined;
      if (item.group && (!group || !parentId)) {
        throw new Error(`Unknown template group: ${item.group}`);
      }

      const node: Node<TopologyNodeData> = {
        id,
        type: "component",
        position: group
          ? { x: item.x - group.x, y: item.y - group.y }
          : { x: origin.x + item.x, y: origin.y + item.y },
        data: {
          componentId: component.id,
          label: item.label ?? component.label,
          category: component.category,
          ...item.config,
        },
      };
      if (parentId) node.parentId = parentId;
      return node;
    },
  );

  const noteNodes = template.notes.map(
    (note): Node<TopologyNoteData> => ({
      id: `note-${nextId("note")}`,
      type: "note",
      position: { x: origin.x + note.x, y: origin.y + note.y },
      style: { width: note.width, height: note.height },
      data: { text: note.text, color: note.color },
    }),
  );

  const edges = template.edges.map(
    ({ from, to, style, ...config }): Edge<TopologyEdgeData> => {
      const source = ids.get(from);
      const target = ids.get(to);
      if (!source || !target) {
        throw new Error(`Unknown template edge: ${from} -> ${to}`);
      }
      return {
        id: `edge-${source}-${target}`,
        source,
        target,
        type: "component",
        data: { style: style ?? "sync", direction: "forward", ...config },
      };
    },
  );

  return { nodes: [...groupNodes, ...componentNodes, ...noteNodes], edges };
}

export const templates: Template[] = [
  {
    id: "three-tier-web-app",
    name: "Three-tier web app",
    description: "CDN, load balancer, two API servers, Redis and PostgreSQL",
    concepts: ["cache hit ratio", "load spike"],
    groups: [
      {
        id: "edge",
        label: "Edge",
        color: cyan,
        x: 200,
        y: 100,
        width: 432,
        height: 260,
      },
      {
        id: "app",
        label: "Application",
        color: blue,
        x: 680,
        y: 40,
        width: 220,
        height: 420,
      },
      {
        id: "data",
        label: "Data",
        color: amber,
        x: 948,
        y: 100,
        width: 432,
        height: 260,
      },
    ],
    notes: [
      {
        id: "try",
        text: "## Try it\n\n1. Give it a **spike** of `3×` the normal traffic, then run. The CDN and Redis absorb most of the extra requests, and the API servers peak at 80% utilization.\n2. PostgreSQL's capacity of 300 req/s is exceeded once load passes about `1.9×`. Its buffer fills after roughly 6 s and it starts dropping requests.\n3. Lower Redis's **hit ratio** and see how much of the database's headroom the cache was providing.",
        color: green,
        x: 0,
        y: 500,
        width: 800,
        height: 210,
      },
    ],
    components: [
      {
        id: "client",
        componentId: "client",
        x: 0,
        y: 206,
        config: { rps: 2000 },
      },
      {
        id: "cdn",
        componentId: "cdn",
        label: "CDN",
        x: 224,
        y: 180,
        group: "edge",
        config: { capacity: 20000, hitRatio: 0.6 },
      },
      {
        id: "lb",
        componentId: "load-balancer",
        label: "Load balancer",
        x: 448,
        y: 180,
        group: "edge",
      },
      {
        id: "api-1",
        componentId: "api-server",
        label: "API server 1",
        x: 710,
        y: 80,
        group: "app",
        config: { capacity: 1500 },
      },
      {
        id: "api-2",
        componentId: "api-server",
        label: "API server 2",
        x: 710,
        y: 280,
        group: "app",
        config: { capacity: 1500 },
      },
      { id: "redis", componentId: "redis", x: 972, y: 180, group: "data" },
      {
        id: "db",
        componentId: "postgresql",
        x: 1196,
        y: 180,
        group: "data",
        config: { capacity: 300, buffer: 1000 },
      },
    ],
    edges: [
      { from: "client", to: "cdn" },
      { from: "cdn", to: "lb" },
      { from: "lb", to: "api-1" },
      { from: "lb", to: "api-2" },
      { from: "api-1", to: "redis" },
      { from: "api-2", to: "redis" },
      { from: "redis", to: "db" },
    ],
  },
  {
    id: "order-pipeline",
    name: "Order pipeline",
    description:
      "Rate-limited gateway, SQS queue, worker and payments with retries",
    concepts: ["async queue", "rate limit", "retries"],
    groups: [
      {
        id: "ingress",
        label: "Ingress",
        color: cyan,
        x: 200,
        y: 110,
        width: 432,
        height: 240,
      },
      {
        id: "messaging",
        label: "Async processing",
        color: purple,
        x: 680,
        y: 110,
        width: 432,
        height: 240,
      },
      {
        id: "backends",
        label: "Backends",
        color: amber,
        x: 1160,
        y: 40,
        width: 220,
        height: 340,
      },
    ],
    notes: [
      {
        id: "try",
        text: "## Try it\n\n1. **Take the worker down.** Clients still get responses because the API only waits for the hand-off to SQS, but every message the queue delivers is lost until it is back.\n2. **Take Stripe down.** Retries pile up on the worker's payment edge until the circuit breaker opens and fails calls fast.\n3. Give it a **spike** of `3×`. The gateway's rate limit starts shedding the excess after about 6 s, while the queue backlog builds and then drains once the spike ends.",
        color: green,
        x: 0,
        y: 420,
        width: 800,
        height: 210,
      },
    ],
    components: [
      {
        id: "client",
        componentId: "client",
        x: 0,
        y: 186,
        config: { rps: 200 },
      },
      {
        id: "gateway",
        componentId: "api-gateway",
        x: 224,
        y: 160,
        group: "ingress",
        config: { rateLimit: 450, rateBurst: 900 },
      },
      {
        id: "api",
        componentId: "api-server",
        x: 448,
        y: 160,
        group: "ingress",
        config: { capacity: 800 },
      },
      {
        id: "queue",
        componentId: "sqs",
        x: 704,
        y: 160,
        group: "messaging",
        config: { capacity: 300 },
      },
      {
        id: "worker",
        componentId: "background-worker",
        x: 928,
        y: 160,
        group: "messaging",
        config: { capacity: 400 },
      },
      {
        id: "db",
        componentId: "postgresql",
        x: 1190,
        y: 70,
        group: "backends",
      },
      {
        id: "pay",
        componentId: "stripe",
        x: 1190,
        y: 260,
        group: "backends",
        config: { failRate: 0.05 },
      },
    ],
    edges: [
      { from: "client", to: "gateway" },
      { from: "gateway", to: "api" },
      { from: "api", to: "queue", style: "async" },
      { from: "queue", to: "worker" },
      { from: "worker", to: "db" },
      { from: "worker", to: "pay", retries: 2, breakerThreshold: 0.5 },
    ],
  },
  {
    id: "resilient-api",
    name: "Resilient API under failure",
    description:
      "Flaky dependency with retries, a circuit breaker and a bounded database line",
    concepts: ["retry storm", "circuit breaker", "timeouts"],
    groups: [
      {
        id: "service",
        label: "Service",
        color: blue,
        x: 200,
        y: 140,
        width: 220,
        height: 260,
      },
      {
        id: "data",
        label: "Data",
        color: amber,
        x: 468,
        y: 40,
        width: 220,
        height: 240,
      },
      {
        id: "external",
        label: "External",
        color: pink,
        x: 468,
        y: 320,
        width: 220,
        height: 160,
      },
    ],
    notes: [
      {
        id: "try",
        text: "## Try it\n\n1. Raise Twilio's **failure rate** to 80%. Failed calls are retried up to 3 times with exponential backoff, so Twilio sees roughly 3× its normal call volume (about 118 req/s instead of 40).\n2. The circuit breaker opens at a 70% failure rate and fails calls fast. Lower the rate and it closes again once a probe succeeds.\n3. Give it a **spike** of `3×` instead: a backlog builds in PostgreSQL's buffer, and requests that wait longer than 500 ms time out.",
        color: green,
        x: 0,
        y: 520,
        width: 760,
        height: 210,
      },
    ],
    components: [
      {
        id: "client",
        componentId: "client",
        x: 0,
        y: 240,
        config: { rps: 100 },
      },
      {
        id: "api",
        componentId: "api-server",
        x: 230,
        y: 214,
        group: "service",
        config: { capacity: 400 },
      },
      {
        id: "db",
        componentId: "postgresql",
        x: 498,
        y: 80,
        group: "data",
        config: { capacity: 250, buffer: 300, timeoutMs: 500 },
      },
      {
        id: "dep",
        componentId: "twilio",
        x: 498,
        y: 360,
        group: "external",
        config: { failRate: 0.05 },
      },
    ],
    edges: [
      { from: "client", to: "api" },
      { from: "api", to: "db" },
      {
        from: "api",
        to: "dep",
        share: 0.4,
        retries: 3,
        breakerThreshold: 0.7,
      },
    ],
  },
];
