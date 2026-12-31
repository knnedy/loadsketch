import { describe, expect, it } from "vitest";
import { BAR, READING, startView } from "./fit-view";

const pane = { width: 390, height: 724 };
const card = { width: 136, height: 104 };

describe("where a design opens on a narrow window", () => {
  it("starts at its left edge, large enough to read", () => {
    const view = startView({ x: 100, y: 0, width: 1356, height: 352 }, { x: 100, y: 120, ...card }, pane);
    expect(view.zoom).toBe(READING);
    expect(100 * view.zoom + view.x).toBeCloseTo(20);
  });

  it("is centred above the bar when there is room", () => {
    const view = startView({ x: 0, y: 40, width: 1356, height: 352 }, { x: 0, y: 160, ...card }, pane);
    const top = 40 * view.zoom + view.y;
    const bottom = 392 * view.zoom + view.y;
    expect(top).toBeCloseTo(pane.height - BAR - bottom);
  });

  it("shows the first component of a design taller than the window", () => {
    for (const y of [0, 900, 1896]) {
      const view = startView({ x: 0, y: 0, width: 1356, height: 2000 }, { x: 0, y, ...card }, pane);
      expect(y * view.zoom + view.y).toBeGreaterThanOrEqual(0);
      expect((y + card.height) * view.zoom + view.y).toBeLessThanOrEqual(pane.height - BAR);
      expect(view.y).toBeLessThanOrEqual(112);
    }
  });

  it("leaves room at the top for the headline of a run", () => {
    for (const height of [600, 780, 1200]) {
      const view = startView({ x: 0, y: 0, width: 1356, height }, { x: 0, y: 0, ...card }, pane);
      expect(view.y).toBeGreaterThanOrEqual(112);
    }
  });
});
