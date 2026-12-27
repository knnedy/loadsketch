import { componentCatalog } from "@/lib/catalog/components";
import { presetFor } from "@/lib/simulation/catalog-presets";
import type { PresetKey } from "@/lib/simulation/presets";
import type {
  AppNode,
  NodeCategory,
  TopologyGroupData,
  TopologyNodeData,
  TopologyNoteData,
} from "@/lib/topology/types";

// The soft tint behind a logo. Only six, so a glance is enough.
export type Kind =
  | "traffic"
  | "network"
  | "compute"
  | "data"
  | "cache"
  | "queue";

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

export const kindOf = (category: NodeCategory) => kinds[category];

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

const known = new Map(componentCatalog.map((item) => [item.id, item]));

export interface Look {
  icon: string;
  kind: Kind;
  type: string;
  preset: PresetKey;
}

export function lookOf({
  componentId,
  category,
}: Pick<TopologyNodeData, "componentId" | "category">): Look {
  const preset = presetFor(componentId, category);
  const item = known.get(componentId);
  return {
    icon: item?.icon ?? "lucide:box",
    kind: kinds[category],
    type: item?.type ?? typeNames[preset],
    preset,
  };
}

export const CARD = { width: 176, height: 104 };
export const CLIENT = { width: 136, height: 104 };
export const cardOf = (preset: PresetKey) =>
  preset === "client" ? CLIENT : CARD;

export const isTraffic = (componentId: string) =>
  known.get(componentId)?.category === "client";

type Of<Data> = AppNode & { data: Data };
export const isPart = (node: AppNode): node is Of<TopologyNodeData> =>
  node.type === "component";
export const isNote = (node: AppNode): node is Of<TopologyNoteData> =>
  node.type === "note";
export const isArea = (node: AppNode): node is Of<TopologyGroupData> =>
  node.type === "group-container";

export function nameOf(node: AppNode) {
  if (!isNote(node)) return (node.data as { label: string }).label;
  const text = node.data.text.replace(/[#*`_[\]]/g, "").trim();
  return text.split("\n")[0] || "Empty note";
}
