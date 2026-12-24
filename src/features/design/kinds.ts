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

const icons = new Map(componentCatalog.map(({ id, icon }) => [id, icon]));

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
  return {
    icon: icons.get(componentId) ?? "lucide:box",
    kind: kinds[category],
    type: typeNames[preset],
    preset,
  };
}

// Shows everything without going under the tools at the top left.
export const FIT = {
  maxZoom: 1.1,
  minZoom: 0.24,
  padding: { left: "100px", right: "28px", top: "36px", bottom: "60px" },
} as const;
export const fit = () =>
  matchMedia("(min-width: 640px)").matches
    ? FIT
    : { ...FIT, padding: "20px" as const };

export const CARD = { width: 216, height: 132 };
export const CLIENT = { width: 152, height: 132 };
export const cardOf = (preset: PresetKey) =>
  preset === "client" ? CLIENT : CARD;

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
