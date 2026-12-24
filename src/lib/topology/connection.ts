import type { Connection, Edge } from "@xyflow/react";
import { markersForDirection } from "./markers";
import type { AppEdge } from "./types";

// Marks a component dragged from the library onto the canvas.
export const DRAG_TYPE = "application/x-faultscape-component";

export const newEdge = (
  link: Pick<Connection, "source" | "target"> & Partial<Connection>,
) =>
  ({
    ...link,
    id: `edge-${link.source}-${link.target}-${Date.now()}`,
    type: "component",
    data: { style: "sync", direction: "forward" },
    ...markersForDirection("forward"),
  }) as AppEdge;

export function isConnectionValid(
  connection: Connection,
  edges: Edge[],
  excludeEdgeId?: string,
): boolean {
  if (!connection.source || !connection.target) return false;
  if (connection.source === connection.target) return false;
  return !edges.some(
    (e) =>
      e.id !== excludeEdgeId &&
      e.source === connection.source &&
      e.target === connection.target,
  );
}
