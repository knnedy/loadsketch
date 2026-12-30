import { expect, it } from "vitest";
import { buildTemplate, templates } from "@/lib/catalog/templates";
import { findingsOf } from "./findings";
import { fromTopology } from "./from-topology";
import { STEADY, type LoadProfile } from "./load-profile";
import { resolveGraph } from "./presets";
import { finish, recordRun } from "./recording";
import { amountAt, roundDown, searchMost, sending, sentBy, spread, topOf } from "./traffic";

it("gives one client all of it, to the last request", () => {
  expect(spread([2000], 12345)).toEqual([12345]);
});

it("keeps everyone's part of the whole", () => {
  expect(spread([4000, 800], 9600)).toEqual([8000, 1600]);
  expect(spread([4000, 800], 0)).toEqual([0, 0]);
});

it("adds up to the total after rounding", () => {
  expect(spread([4000, 800], 400000)).toEqual([333300, 66700]);
  const thirds = spread([1, 1, 1], 1000);
  expect(thirds.reduce((a, b) => a + b, 0)).toBe(1000);
});

it("starts out equal when nobody sends anything", () => {
  expect(spread([0, 0], 300)).toEqual([150, 150]);
});

it("has a scale that ends at a round number, with room past the limit", () => {
  expect(topOf(2000, null)).toBe(10000);
  expect(topOf(2000, 3700)).toBe(10000);
  expect(topOf(4800, 12000)).toBe(25000);
  expect(topOf(55, 110)).toBe(300);
  expect(topOf(100, 2000)).toBe(2500);
  expect(topOf(0, null)).toBe(500);
  expect(topOf(30000, 3700, 1.5)).toBe(50000);
});

it("goes in round steps, and catches on what means something", () => {
  expect(roundDown(3789)).toBe(3700);
  expect(amountAt(3620, 10000, [2345, 3700])).toBe(3700);
  expect(amountAt(2400, 10000, [2345, 3700])).toBe(2345);
  expect(amountAt(5012, 10000, [2345, 3700])).toBe(5000);
  expect(amountAt(40, 10000, [2345, 3700])).toBe(0);
});

const RAMP: LoadProfile = { kind: "ramp", startS: 60, durationS: 120, from: 1, to: 3 };
const SPIKE: LoadProfile = { kind: "spike", startS: 60, durationS: 120, factor: 3 };
const graphOf = (id: string) => {
  let last = 0;
  const built = buildTemplate(templates.find((each) => each.id === id)!, () => ++last, { x: 0, y: 0 });
  return resolveGraph(fromTopology(built.nodes, built.edges));
};

// The slider and the headline have to say the same.
it.each([
  ["three-tier-web-app", STEADY],
  ["three-tier-web-app", SPIKE],
  ["chat-app", STEADY],
  ["chat-app", RAMP],
  ["url-shortener", SPIKE],
  ["ride-hailing", SPIKE],
])("finds the most %s keeps up with", (id, load) => {
  const graph = graphOf(id);
  const most = finish(searchMost(graph, load))!;
  const problemAt = (total: number) =>
    findingsOf(recordRun(sending(graph, total), load), new Map()).problem;
  expect(problemAt(roundDown(most))).toBeNull();
  expect(problemAt(most * 1.05)).not.toBeNull();
});

// It is the design's own, so it doesn't matter how much is sent now.
it("finds the same most, however much is sent", () => {
  const graph = graphOf("saas-starter");
  const most = finish(searchMost(graph, STEADY))!;
  const other = finish(searchMost(sending(graph, sentBy(graph) * 7), STEADY))!;
  expect(Math.abs(other / most - 1)).toBeLessThan(0.03);
});
