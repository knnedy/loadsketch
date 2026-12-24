import type {
  Connection,
  Edge,
  EdgeChangeset,
  NodeChangeset,
} from "@xyflow/react";
import type { TemporalState } from "zundo";
import type { StoreApi } from "zustand";
import type { ComponentDef } from "@/lib/catalog/components";
import type { Template } from "@/lib/catalog/templates";
import type {
  AppEdge,
  AppNode,
  EdgeDirection,
  EdgeStyle,
  TopologyEdgeData,
  TopologyNodeData,
} from "@/lib/topology/types";

// Every slice needs the whole state type, so the types live apart from the
// slices. That keeps the store files from importing each other in a loop.

export type InspectedTarget = { kind: "node" | "edge"; id: string };

export type NodeConfigPatch = Partial<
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

export interface NodesSlice {
  nodes: AppNode[];
  onNodesChange: (changes: NodeChangeset<AppNode>) => void;
  addComponent: (component: ComponentDef) => void;
  updateNodeConfig: (id: string, patch: NodeConfigPatch) => void;
  updateSelectedConfig: (
    patch: NodeConfigPatch,
    appliesTo?: (data: TopologyNodeData) => boolean,
  ) => void;
  renameNode: (id: string, label: string) => void;
  duplicateNode: (id: string) => void;
  deleteNode: (id: string) => void;
  reparentNode: (
    nodeId: string,
    targetGroupId: string | null,
    positionAbsolute: { x: number; y: number },
  ) => void;
}

export type EdgeRetryPatch = Partial<
  Pick<TopologyEdgeData, "retries" | "backoffMs">
>;

export type EdgeBreakerPatch = Partial<
  Pick<TopologyEdgeData, "breakerThreshold" | "breakerCooldownMs">
>;

export interface EdgesSlice {
  edges: AppEdge[];
  onEdgesChange: (changes: EdgeChangeset<AppEdge>) => void;
  onConnect: (connection: Connection) => void;
  reconnectEdge: (
    oldEdge: Edge<TopologyEdgeData>,
    newConnection: Connection,
  ) => void;
  deleteEdge: (id: string) => void;
  updateEdgeLabel: (id: string, label: string) => void;
  updateEdgeStyle: (id: string, style: EdgeStyle) => void;
  updateEdgeDirection: (id: string, direction: EdgeDirection) => void;
  updateEdgeShare: (id: string, share: number | undefined) => void;
  updateEdgeRetry: (id: string, patch: EdgeRetryPatch) => void;
  updateEdgeBreaker: (id: string, patch: EdgeBreakerPatch) => void;
  updateSelectedEdges: (patch: {
    style?: EdgeStyle;
    direction?: EdgeDirection;
  }) => void;
}

export interface SelectionSlice {
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  inspected: InspectedTarget | null;
  detailsOpen: boolean;
  selectNode: (id: string | null) => void;
  selectEdge: (id: string | null) => void;
  selectOnly: (id: string) => void;
  openDetails: () => void;
  syncSelection: (nodeIds: string[], edgeIds: string[]) => void;
  deleteSelection: () => void;
}

export interface AnnotationsSlice {
  addGroup: () => void;
  renameGroup: (id: string, label: string) => void;
  updateGroupColor: (id: string, color: string) => void;
  addNote: () => void;
  updateNoteText: (id: string, text: string) => void;
  updateNoteColor: (id: string, color: string) => void;
}

export interface DiagramSlice {
  insertTemplate: (template: Template) => void;
  insertTopology: (nodes: AppNode[], edges: AppEdge[]) => void;
  tidyLayout: () => Promise<void>;
  replaceTopology: (nodes: AppNode[], edges: AppEdge[]) => void;
}

export interface ViewSlice {
  showMiniMap: boolean;
  toggleMiniMap: () => void;
  snapToGrid: boolean;
  toggleSnapToGrid: () => void;
}

export type ActivePanel =
  | "palette"
  | "templates"
  | "search"
  | "shortcuts"
  | "history"
  | "save-template"
  | "share";

export interface UiSlice {
  activePanel: ActivePanel | null;
  openPanel: (panel: ActivePanel) => void;
  closePanel: () => void;
  togglePanel: (panel: ActivePanel) => void;
}

export type TopologyState = NodesSlice &
  EdgesSlice &
  SelectionSlice &
  AnnotationsSlice &
  DiagramSlice &
  ViewSlice &
  UiSlice & {
    // Set once at creation for the shared viewer. The UI hides or disables
    // every editing control; writes are refused server-side regardless.
    readOnly: boolean;
  };

export type TopologyTemporal = StoreApi<
  TemporalState<Pick<TopologyState, "nodes" | "edges">>
>;
