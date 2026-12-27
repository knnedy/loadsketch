import { Position } from "@xyflow/react";
import { describe, expect, it } from "vitest";
import { drawLink } from "./draw-link";
import { polylineHitsAny } from "./route-path";

const ends = {
  sourceX: 0,
  sourceY: 0,
  sourcePosition: Position.Right,
  targetX: 600,
  targetY: 200,
  targetPosition: Position.Left,
};
const turnsAt = (points: { x: number; y: number }[]) =>
  points.find(({ y }, i) => points[i + 1] && points[i + 1].y !== y)?.x;

describe("drawLink", () => {
  it("turns halfway when nothing is in the way", () => {
    expect(turnsAt(drawLink(ends, [], []))).toBe(300);
  });

  it("turns at the end of its way rather than through a group", () => {
    const area = { x: 200, y: 100, width: 250, height: 200 };
    const line = drawLink(ends, [], [area]);
    expect(turnsAt(line)).toBeGreaterThan(450);
    expect(polylineHitsAny(line, [area])).toBe(false);
  });

  it("turns at the start when that is the free side", () => {
    const area = { x: 200, y: -100, width: 250, height: 200 };
    expect(turnsAt(drawLink(ends, [], [area]))).toBeLessThan(200);
  });

  it("still goes around cards, even if that means crossing a group", () => {
    const cards = [
      { x: 200, y: -50, width: 176, height: 104 },
      { x: 200, y: 150, width: 176, height: 104 },
    ];
    const line = drawLink(ends, cards, [{ x: 100, y: -200, width: 400, height: 600 }]);
    expect(polylineHitsAny(line, cards)).toBe(false);
  });
});
