import { MarkerType } from "@xyflow/react";
import type { EdgeDirection } from "./types";

export function markersForDirection(direction: EdgeDirection) {
  const arrow = { type: MarkerType.ArrowClosed };
  return {
    markerEnd:
      direction === "forward" || direction === "bidirectional"
        ? arrow
        : undefined,
    markerStart: direction === "bidirectional" ? arrow : undefined,
  };
}
