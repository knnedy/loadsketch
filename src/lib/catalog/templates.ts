import type { Edge, Node } from "@xyflow/react";
import type {
  EdgeStyle,
  TopologyEdgeData,
  TopologyGroupData,
  TopologyNodeData,
  TopologyNoteData,
} from "@/lib/types/topology";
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

// Template coordinates are absolute. Nodes inside a group are converted to
// group-relative positions here, and groups come first because React Flow
// requires parents to precede their children.
export function buildTemplate(
  template: Template,
  nextId: TemplateIds,
  origin: { x: number; y: number },
): BuiltTemplate {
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
      if (parentId) {
        node.parentId = parentId;
        node.extent = "parent";
      }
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
    groups: [
      {
        id: "edge",
        label: "Edge",
        color: cyan,
        x: 260,
        y: 20,
        width: 520,
        height: 310,
      },
      {
        id: "app",
        label: "Application",
        color: blue,
        x: 820,
        y: 20,
        width: 264,
        height: 310,
      },
      {
        id: "data",
        label: "Data",
        color: amber,
        x: 1124,
        y: 20,
        width: 520,
        height: 310,
      },
    ],
    notes: [
      {
        id: "try",
        text: "Try it: open Load, choose Spike and set the multiplier to 3×. The CDN and Redis absorb most of the extra traffic and the API servers peak around 80% utilization, but PostgreSQL saturates once load passes about 1.9×: its buffer fills and it starts dropping requests. Then lower Redis's hit ratio and watch how much of the database's headroom the cache was providing.",
        color: green,
        x: 0,
        y: 360,
        width: 780,
        height: 150,
      },
    ],
    components: [
      {
        id: "client",
        componentId: "client",
        x: 0,
        y: 140,
        config: { rps: 2000 },
      },
      {
        id: "cdn",
        componentId: "cdn",
        x: 284,
        y: 140,
        group: "edge",
        config: { capacity: 20000, hitRatio: 0.6 },
      },
      {
        id: "lb",
        componentId: "load-balancer",
        label: "Load balancer",
        x: 534,
        y: 140,
        group: "edge",
      },
      {
        id: "api-1",
        componentId: "api-server",
        label: "API server 1",
        x: 844,
        y: 80,
        group: "app",
        config: { capacity: 1500 },
      },
      {
        id: "api-2",
        componentId: "api-server",
        label: "API server 2",
        x: 844,
        y: 200,
        group: "app",
        config: { capacity: 1500 },
      },
      { id: "redis", componentId: "redis", x: 1148, y: 140, group: "data" },
      {
        id: "db",
        componentId: "postgresql",
        x: 1398,
        y: 140,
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
    groups: [
      {
        id: "ingress",
        label: "Ingress",
        color: cyan,
        x: 260,
        y: 20,
        width: 520,
        height: 310,
      },
      {
        id: "messaging",
        label: "Async processing",
        color: purple,
        x: 820,
        y: 20,
        width: 520,
        height: 310,
      },
      {
        id: "backends",
        label: "Backends",
        color: amber,
        x: 1380,
        y: 20,
        width: 264,
        height: 310,
      },
    ],
    notes: [
      {
        id: "try",
        text: "Try it: kill the worker. Clients keep getting responses because the API only waits for the hand-off to SQS, but every message the queue delivers is lost until you revive it. Kill Stripe instead and the retries on the worker's payment edge pile up until the circuit breaker opens and fails calls fast. A 3× load spike shows the gateway rate limit shedding the excess while the queue backlog builds, then drains.",
        color: green,
        x: 0,
        y: 360,
        width: 780,
        height: 150,
      },
    ],
    components: [
      {
        id: "client",
        componentId: "client",
        x: 0,
        y: 140,
        config: { rps: 200 },
      },
      {
        id: "gateway",
        componentId: "api-gateway",
        x: 284,
        y: 140,
        group: "ingress",
        config: { rateLimit: 450, rateBurst: 900 },
      },
      {
        id: "api",
        componentId: "api-server",
        x: 534,
        y: 140,
        group: "ingress",
        config: { capacity: 800 },
      },
      {
        id: "queue",
        componentId: "sqs",
        x: 844,
        y: 140,
        group: "messaging",
        config: { capacity: 300 },
      },
      {
        id: "worker",
        componentId: "background-worker",
        x: 1094,
        y: 140,
        group: "messaging",
        config: { capacity: 400 },
      },
      {
        id: "db",
        componentId: "postgresql",
        x: 1404,
        y: 80,
        group: "backends",
      },
      {
        id: "pay",
        componentId: "stripe",
        x: 1404,
        y: 200,
        group: "backends",
        config: { capacity: 500, failRate: 0.05 },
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
    groups: [
      {
        id: "service",
        label: "Service",
        color: blue,
        x: 260,
        y: 20,
        width: 264,
        height: 360,
      },
      {
        id: "data",
        label: "Data",
        color: amber,
        x: 564,
        y: 20,
        width: 264,
        height: 170,
      },
      {
        id: "external",
        label: "External",
        color: pink,
        x: 564,
        y: 210,
        width: 264,
        height: 170,
      },
    ],
    notes: [
      {
        id: "try",
        text: "Try it: select Twilio and raise its error rate to 80%. Failed calls are retried up to 3 times, so Twilio sees about three times its normal call volume until the circuit breaker opens at a 70% failure rate and fails calls fast; lower the error rate and the breaker closes again once a probe succeeds. A 3× load spike instead builds a backlog in PostgreSQL's buffer, and requests that wait longer than 500 ms time out.",
        color: green,
        x: 0,
        y: 420,
        width: 780,
        height: 150,
      },
    ],
    components: [
      {
        id: "client",
        componentId: "client",
        x: 0,
        y: 175,
        config: { rps: 100 },
      },
      {
        id: "api",
        componentId: "api-server",
        x: 284,
        y: 175,
        group: "service",
        config: { capacity: 400 },
      },
      {
        id: "db",
        componentId: "postgresql",
        x: 588,
        y: 80,
        group: "data",
        config: { capacity: 250, buffer: 300, timeoutMs: 500 },
      },
      {
        id: "dep",
        componentId: "twilio",
        x: 588,
        y: 270,
        group: "external",
        config: { capacity: 150, failRate: 0.05 },
      },
    ],
    edges: [
      { from: "client", to: "api" },
      { from: "api", to: "db" },
      { from: "api", to: "dep", share: 0.4, retries: 3, breakerThreshold: 0.7 },
    ],
  },
];
