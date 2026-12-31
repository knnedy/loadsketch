import type {
  Connection,
  Edge,
  EdgeChangeset,
  NodeChangeset,
} from "@xyflow/react";
import type { TemporalState } from "zundo";
import type { StoreApi } from "zustand";
import type { ComponentDef } from "@/lib/catalog/components";
import type { InkId } from "@/lib/catalog/colors";
import type { Template } from "@/lib/catalog/templates";
import type { Point, Size } from "@/lib/topology/placement";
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
    | "atOnce"
    | "rateLimit"
    | "rateBurst"
    | "maxInstances"
    | "targetBusy"
    | "startupS"
    | "quietS"
    | "takesOver"
    | "noticeS"
    | "returnS"
    | "passesOn"
    | "items"
    | "reading"
    | "partitions"
  >
>;

// Where something new goes. `at` is a point on the canvas. `after` is the
// component it follows, which it is also connected to, and `before` the one it calls.
export interface Placement {
  size: Size;
  at?: Point;
  after?: string;
  // Nobody asked for that link, so it can be undone by itself.
  guessed?: boolean;
  before?: string;
}

export interface NodesSlice {
  nodes: AppNode[];
  onNodesChange: (changes: NodeChangeset<AppNode>) => void;
  addComponent: (component: ComponentDef, place?: Placement) => string;
  // Puts it between a component and these links, which lead to it from now on.
  putBefore: (component: ComponentDef, id: string, links: string[], size: Size, config: NodeConfigPatch) => string;
  updateNodeConfig: (id: string, patch: NodeConfigPatch) => void;
  updateNodeConfigs: (patches: Map<string, NodeConfigPatch>) => void;
  updateSelectedConfig: (
    patch: NodeConfigPatch,
    appliesTo?: (data: TopologyNodeData) => boolean,
  ) => void;
  renameNode: (id: string, label: string) => void;
  reparentNode: (
    nodeId: string,
    targetGroupId: string | null,
    positionAbsolute: { x: number; y: number },
  ) => void;
}

export type EdgeRetryPatch = Partial<
  Pick<TopologyEdgeData, "retries" | "retryLimit" | "backoffMs" | "timeoutMs">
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
}

export interface SelectionSlice {
  select: (nodeIds: string[], edgeIds?: string[]) => void;
  deleteSelection: () => void;
}

export interface AnnotationsSlice {
  // Draws the group around these nodes, or at a point when there are none.
  addGroup: (place?: { around?: string[]; at?: Point }) => string;
  renameGroup: (id: string, label: string) => void;
  addNote: (at?: Point, width?: number) => string;
  updateNoteText: (id: string, text: string) => void;
  // Null when there is nothing left to try, or nobody wants to.
  setTried: (id: string, tried: number[] | null) => void;
  updateColor: (id: string, color: string) => void;
  updateInk: (id: string, ink: InkId) => void;
}

export interface DiagramSlice {
  // Beside everything else, or instead of it.
  insertTemplate: (template: Template, instead?: boolean) => void;
  // With its top left corner at a point, or beside everything else. Gives the new ids.
  insertTopology: (nodes: AppNode[], edges: AppEdge[], at?: Point) => string[];
  // With their links and what is in them. Gives each one's copy.
  copyNodes: (ids: Iterable<string>, by: Point) => Map<string, string>;
  // To points on the canvas, as one step to undo.
  moveNodes: (places: Map<string, Point>) => void;
  tidyLayout: () => void;
  replaceTopology: (nodes: AppNode[], edges: AppEdge[]) => void;
}

export interface ViewSlice {
  showMiniMap: boolean;
  toggleMiniMap: () => void;
  snapToGrid: boolean;
  toggleSnapToGrid: () => void;
}

export type ActivePanel =
  | "search"
  | "shortcuts"
  | "history"
  | "save-template"
  | "share"
  | "export"
  | "report";

export interface Library {
  tab: "components" | "templates";
  // Where the next component goes, when a link was dropped on empty canvas.
  at?: Point;
  after?: string;
}

export interface UiSlice {
  activePanel: ActivePanel | null;
  openPanel: (panel: ActivePanel) => void;
  closePanel: () => void;
  library: Library | null;
  openLibrary: (library: Library | null) => void;
  // Just placed. Its settings stay closed, so several can be added in a row.
  placed: string | null;
  // The one added last, which the next one follows when nothing is selected.
  last: string | null;
  // The note being written in.
  writing: string | null;
  write: (id: string | null) => void;
  // Off while designing. On, traffic runs and every card shows its load.
  running: boolean;
  // What the run leaves alone, because it belongs to another design.
  aside: ReadonlySet<string>;
  // While running, whether the results are open or closed to one line.
  showRun: boolean;
  setShowRun: (show: boolean) => void;
  // Something to tell that belongs to no window. It goes away by itself.
  message: { text: string } | null;
  say: (text: string | null) => void;
  // How every card is drawn while the diagram is being saved as an image.
  drawAll: "full" | "simple" | null;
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
