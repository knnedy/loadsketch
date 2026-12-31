import type { Edge, Node } from "@xyflow/react";
import type { Fanout } from "@/lib/simulation/types";

export type NodeCategory =
  | "client"
  | "networking"
  | "compute"
  | "database"
  | "cache"
  | "messaging"
  | "auth"
  | "storage"
  | "search"
  | "monitoring"
  | "ai"
  | "integrations";

export interface TopologyNodeData extends Record<string, unknown> {
  componentId: string;
  label: string;
  category: NodeCategory;
  capacity?: number;
  instances?: number;
  buffer?: number;
  hitRatio?: number;
  fanout?: Fanout;
  latencyMs?: number;
  failRate?: number;
  rps?: number;
  timeoutMs?: number;
  atOnce?: number;
  rateLimit?: number;
  rateBurst?: number;
  maxInstances?: number;
  targetBusy?: number;
  startupS?: number;
  quietS?: number;
  takesOver?: boolean;
  noticeS?: number;
  returnS?: number;
  passesOn?: boolean;
  items?: number;
  reading?: number;
  partitions?: number;
  // On a client: which of the designs on this canvas it came with. See `designs.ts`.
  design?: number;
}

export interface TopologyGroupData extends Record<string, unknown> {
  label: string;
  color: string;
  // The colour of the name, when it isn't the one that matches.
  ink?: string;
}

export interface TopologyNoteData extends Record<string, unknown> {
  text: string;
  color: string;
  // The colour of the text, when it isn't the one that matches the paper.
  ink?: string;
  // The template it came with, while there is something left to try in it, and
  // which of those are done.
  tries?: string;
  tried?: number[];
  design?: number;
}

export interface TopologyEdgeData extends Record<string, unknown> {
  label?: string;
  style: EdgeStyle;
  direction: EdgeDirection;
  share?: number;
  retries?: number;
  retryLimit?: number;
  backoffMs?: number;
  timeoutMs?: number;
  breakerThreshold?: number;
  breakerCooldownMs?: number;
}

export type EdgeStyle = "sync" | "async";
export type EdgeDirection = "forward" | "bidirectional" | "none";

export type AppNode = Node<
  TopologyNodeData | TopologyGroupData | TopologyNoteData
>;
export type AppEdge = Edge<TopologyEdgeData>;

export interface InitialTopology {
  nodes: AppNode[];
  edges: AppEdge[];
}
