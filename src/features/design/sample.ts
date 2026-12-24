import type { LoadProfile } from "@/lib/simulation/load-profile";
import { markersForDirection } from "@/lib/topology/markers";
import type {
  AppEdge,
  AppNode,
  InitialTopology,
  TopologyEdgeData,
  TopologyNodeData,
} from "@/lib/topology/types";
import { CARD, CLIENT } from "./kinds";

const GAP = 40;
// Room for the label of the link that turns up to the queue.
const TURN = 72;
const PAD = 16;
const TITLE = 46;
const STEP = CARD.width + GAP;
const AREA = {
  width: STEP + CARD.width + PAD * 2,
  height: TITLE + CARD.height + PAD,
};
const LOWER = AREA.height + 24;
const ROW = LOWER + TITLE;
const column = (n: number) =>
  (n ? CLIENT.width + GAP + STEP * (n - 1) : 0) + (n > 2 ? TURN - GAP : 0);

const area = (id: string, label: string, color: string, y: number): AppNode => ({
  id,
  type: "group-container",
  position: { x: column(3), y },
  style: AREA,
  data: { label, color },
  zIndex: -1,
});

const part = (
  id: string,
  at: [number, number],
  data: TopologyNodeData,
  parentId?: string,
): AppNode => ({
  id,
  type: "component",
  position: { x: at[0], y: at[1] },
  data,
  ...(parentId && { parentId }),
});

const link = (
  source: string,
  target: string,
  data: Partial<TopologyEdgeData> = {},
): AppEdge => ({
  id: `${source}>${target}`,
  type: "component",
  source,
  target,
  data: { style: "sync", direction: "forward", ...data },
  ...markersForDirection("forward"),
});

export const SPIKE: LoadProfile = {
  kind: "spike",
  startS: 60,
  durationS: 120,
  factor: 3,
};

export const sample: InitialTopology = {
  nodes: [
    area("group-1", "Orders", "#9B7FE8", 0),
    area("group-2", "Data", "#5A89E8", LOWER),
    part("client-1", [column(0), ROW], {
      componentId: "client",
      label: "Clients",
      category: "client",
      rps: 2500,
    }),
    part("cloudflare-cdn-2", [column(1), ROW], {
      componentId: "cloudflare-cdn",
      label: "Cloudflare",
      category: "networking",
      capacity: 20000,
      hitRatio: 0.6,
    }),
    part("api-server-3", [column(2), ROW], {
      componentId: "api-server",
      label: "API server",
      category: "compute",
      capacity: 1700,
      instances: 2,
    }),
    part(
      "redis-4",
      [PAD, TITLE],
      { componentId: "redis", label: "Redis", category: "cache" },
      "group-2",
    ),
    part(
      "postgresql-5",
      [PAD + STEP, TITLE],
      {
        componentId: "postgresql",
        label: "PostgreSQL",
        category: "database",
        capacity: 300,
        buffer: 1000,
      },
      "group-2",
    ),
    part(
      "rabbitmq-6",
      [PAD, TITLE],
      {
        componentId: "rabbitmq",
        label: "RabbitMQ",
        category: "messaging",
        capacity: 250,
      },
      "group-1",
    ),
    part(
      "background-worker-7",
      [PAD + STEP, TITLE],
      {
        componentId: "background-worker",
        label: "Order worker",
        category: "compute",
        capacity: 300,
      },
      "group-1",
    ),
    {
      id: "note-8",
      type: "note",
      position: { x: 0, y: 0 },
      style: { width: column(2) - GAP, height: 164 },
      data: {
        text: "# Flash sale\n\nTraffic triples at **1:00** for two minutes. One request in ten places an order.\n\n- [ ] Find what gives up first\n- [ ] Fix it, then try a bigger spike",
        color: "#E8A93D",
      },
    },
  ],
  edges: [
    link("client-1", "cloudflare-cdn-2"),
    link("cloudflare-cdn-2", "api-server-3"),
    link("api-server-3", "redis-4"),
    link("redis-4", "postgresql-5"),
    link("api-server-3", "rabbitmq-6", {
      style: "async",
      share: 0.1,
      label: "AMQP",
    }),
    link("rabbitmq-6", "background-worker-7"),
  ],
};
