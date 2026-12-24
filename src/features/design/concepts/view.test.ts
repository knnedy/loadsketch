import { describe, expect, it } from "vitest";
import { recordRun, sceneNodes } from "../scene";
import { conceptList } from ".";
import { glide, scatter, targetOf } from "./view";

const { graph, frames } = recordRun(
  {},
  { kind: "spike", startS: 60, durationS: 120, factor: 3 },
);

describe("what a concept draws", () => {
  it("is calm before the spike", () => {
    const { db } = targetOf(graph, frames[40]).nodes;
    expect(db).toMatchObject({ waiting: 0, loss: 0, hot: 0 });
  });

  it("shows a full line and the lost share during the spike", () => {
    const { db } = targetOf(graph, frames[110]).nodes;
    const real = frames[110].nodes.db;
    expect(db.waiting).toBeCloseTo(1, 2);
    expect(db.hot).toBe(1);
    expect(db.loss).toBeCloseTo(real.dropped / real.offered);
  });

  it("glides to the engine's exact values and then stops", () => {
    const view = targetOf(graph, frames[40]);
    const target = targetOf(graph, frames[110]);
    let steps = 0;
    while (glide(view, target, 0.016, 0) && steps < 1000) steps++;
    expect(steps).toBeGreaterThan(5);
    expect(steps).toBeLessThan(1000);
    expect(view.nodes).toEqual(target.nodes);
  });

  it("fills every slot exactly once", () => {
    const ranks = [...scatter(30)].sort((a, b) => a - b);
    expect(ranks).toEqual(Array.from({ length: 30 }, (_, i) => i));
  });

  it.each(conceptList)("$name has a place for every component", (concept) => {
    const ids = sceneNodes.map((node) => node.id).sort();
    expect(Object.keys(concept.places).sort()).toEqual(ids);
  });
});
