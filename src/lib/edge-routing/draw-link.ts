import type { getSmoothStepPath } from "@xyflow/react";
import { routeEdge, type Point, type Rect, type Side } from "./route-edge";
import { defaultPolyline, polylineHitsAny } from "./route-path";

type Ends = Pick<
  Parameters<typeof getSmoothStepPath>[0],
  "sourceX" | "sourceY" | "sourcePosition" | "targetX" | "targetY" | "targetPosition"
>;

// How far from a card a link turns, in the middle of the space between two.
const TURN = 29;

// The corners of a link. It turns halfway, or next to one of its ends if that
// keeps it out of the way. `areas` are groups that it has no part in.
export function drawLink(ends: Ends, obstacles: Rect[], areas: Rect[]): Point[] {
  const { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition } = ends;
  const base = defaultPolyline(ends);
  const free = base.length >= 2 && !polylineHitsAny(base, obstacles);
  if (free && !polylineHitsAny(base, areas)) return base;

  if (sourcePosition === "right" && targetPosition === "left" && targetX - sourceX > TURN * 2) {
    for (const centerX of [targetX - TURN, sourceX + TURN]) {
      const line = defaultPolyline({ ...ends, centerX });
      if (!polylineHitsAny(line, obstacles) && !polylineHitsAny(line, areas)) return line;
    }
  }
  if (free) return base;

  const around = routeEdge(
    { point: { x: sourceX, y: sourceY }, side: sourcePosition as Side },
    { point: { x: targetX, y: targetY }, side: targetPosition as Side },
    obstacles,
  );
  const points = around ?? base;
  return points.length >= 2
    ? points
    : [
        { x: sourceX, y: sourceY },
        { x: targetX, y: targetY },
      ];
}
