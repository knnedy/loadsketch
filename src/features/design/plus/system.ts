import type { Node } from "@xyflow/react";
import type { ComponentDef } from "@/lib/catalog/components";
import { presetFor } from "@/lib/simulation/catalog-presets";
import type { NodeOverrides, PresetKey } from "@/lib/simulation/presets";
import type { NodeCategory } from "@/lib/topology/types";
import type { Kind, LinkEdge } from "../scene";

export type PlusPart = {
  label: string;
  type: string;
  icon: string;
  kind: Kind;
  preset: PresetKey;
  config: NodeOverrides;
};
export type PlusPartNode = Node<PlusPart, "part">;
export type PlusGroupNode = Node<{ label: string }, "area">;
export type PlusNode = PlusPartNode | PlusGroupNode;

export const isPart = (node: PlusNode): node is PlusPartNode =>
  node.type === "part";

export const CARD = { width: 216, height: 132 };
export const CLIENT = { width: 168, height: 132 };
export const sizeOf = (preset: PresetKey) =>
  preset === "client" ? CLIENT : CARD;

const kinds: Record<NodeCategory, Kind> = {
  client: "traffic",
  networking: "network",
  compute: "compute",
  ai: "compute",
  database: "data",
  storage: "data",
  search: "data",
  cache: "cache",
  messaging: "queue",
  auth: "traffic",
  monitoring: "traffic",
  integrations: "traffic",
};

const typeNames: Record<PresetKey, string> = {
  client: "Traffic",
  cache: "Cache",
  loadBalancer: "Load balancer",
  gateway: "Gateway",
  compute: "Server",
  database: "Database",
  queue: "Queue",
  external: "Outside service",
};

export function partFrom({ id, label, category, icon }: ComponentDef): PlusPart {
  const preset = presetFor(id, category);
  return {
    label,
    type: typeNames[preset],
    icon,
    kind: kinds[category],
    preset,
    config: {},
  };
}

const PAD = 20;
const TITLE = 40;
const GAP = 64;

interface Spot {
  id: string;
  data: PlusPart;
  // Column and row, either on the canvas or inside `area`.
  at: [number, number];
  area?: string;
}

const spots: Spot[] = [
  {
    id: "client",
    at: [0, 0],
    data: {
      label: "Clients",
      type: "Traffic",
      icon: "lucide:users",
      kind: "traffic",
      preset: "client",
      config: { rps: 2500 },
    },
  },
  {
    id: "cdn",
    at: [1, 0],
    data: {
      label: "Cloudflare",
      type: "Cache",
      icon: "logos:cloudflare-icon",
      kind: "network",
      preset: "cache",
      config: { capacity: 20000, hitRatio: 0.6 },
    },
  },
  {
    id: "api",
    at: [2, 0],
    data: {
      label: "API server",
      type: "Server",
      icon: "logos:nodejs-icon",
      kind: "compute",
      preset: "compute",
      config: { capacity: 1700, instances: 2 },
    },
  },
  {
    id: "redis",
    at: [0, 0],
    area: "data",
    data: {
      label: "Redis",
      type: "Cache",
      icon: "logos:redis",
      kind: "cache",
      preset: "cache",
      config: {},
    },
  },
  {
    id: "db",
    at: [1, 0],
    area: "data",
    data: {
      label: "PostgreSQL",
      type: "Database",
      icon: "logos:postgresql",
      kind: "data",
      preset: "database",
      config: { capacity: 300, buffer: 1000 },
    },
  },
  {
    id: "orders",
    at: [0, 0],
    area: "orders",
    data: {
      label: "RabbitMQ",
      type: "Queue",
      icon: "logos:rabbitmq-icon",
      kind: "queue",
      preset: "queue",
      config: { capacity: 250 },
    },
  },
  {
    id: "worker",
    at: [1, 0],
    area: "orders",
    data: {
      label: "Order worker",
      type: "Server",
      icon: "logos:nodejs-icon",
      kind: "compute",
      preset: "compute",
      config: { capacity: 300 },
    },
  },
];

// `tall` runs the diagram from top to bottom, for narrow screens.
export function startingNodes(tall: boolean): PlusNode[] {
  const step = tall ? CARD.height + 48 : CARD.width + GAP;
  const area = tall
    ? { width: CARD.width + PAD * 2, height: TITLE + step + CARD.height + PAD }
    : { width: step + CARD.width + PAD * 2, height: TITLE + CARD.height + PAD };
  const between = 24;
  const across = tall ? area.width : area.height;
  // The main path runs straight into the last area. That leaves the top left
  // free for the results.
  const main = tall ? across + between / 2 : across + between + TITLE;
  const areas = [
    { id: "orders", label: "Orders" },
    { id: "data", label: "Data" },
  ].map(({ id, label }, i): PlusGroupNode => {
    const side = i * (across + between);
    const along = tall ? step * 3 : CLIENT.width + GAP + step * 2;
    return {
      id: `area-${id}`,
      type: "area",
      position: tall ? { x: side, y: along } : { x: along, y: side },
      style: area,
      data: { label },
      selectable: false,
      deletable: false,
      zIndex: -1,
    };
  });
  return [
    ...areas,
    ...spots.map(({ id, at: [column], area: inside, data }): PlusPartNode => {
      const { width } = sizeOf(data.preset);
      const along = tall
        ? step * column
        : column
          ? CLIENT.width + GAP + step * (column - 1)
          : 0;
      const position = inside
        ? tall
          ? { x: PAD, y: TITLE + step * column }
          : { x: PAD + step * column, y: TITLE }
        : tall
          ? { x: main - width / 2, y: along }
          : { x: along, y: main };
      return {
        id,
        type: "part",
        position,
        data,
        ...(inside && { parentId: `area-${inside}` }),
      };
    }),
  ];
}

export const linkBetween = (
  source: string,
  target: string,
  share = 1,
): LinkEdge => ({
  id: `${source}>${target}`,
  type: "link",
  source,
  target,
  data: { share },
});
