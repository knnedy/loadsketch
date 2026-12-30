import { expect, it } from "vitest";
import measured from "@/lib/simulation/reference/agreement.json";
import { goals, groups, mostOff, played, published, worst } from "./agreement";
import { SITUATIONS } from "./situations";

it("shows every design that was compared", () => {
  expect(groups.flatMap(({ gaps }) => gaps.answered)).toHaveLength(measured.designs.length);
  expect(played.map(({ id }) => id)).toEqual(SITUATIONS.map(({ id }) => id));
  for (const { ours, each } of played) expect(ours.answered).toHaveLength(each.answered.length);
});

it("never says it is closer than it is", () => {
  expect(mostOff([{ name: "a", off: -2.96 }, { name: "b", off: 1 }])).toBe(3);
  expect(mostOff([{ name: "a", off: 1.01 }])).toBe(1.1);
  expect(worst("answered")).toBeLessThanOrEqual(4);
});

it("asked every design the same goals", () => {
  expect(Number.isInteger(goals.each)).toBe(true);
  expect(goals.close).toBeLessThanOrEqual(20);
});

it("links to where each published number comes from", () => {
  expect(published.length).toBeGreaterThan(40);
  for (const { says, url } of published) {
    expect(says).toBeTruthy();
    expect(url).toMatch(/^https:/);
  }
});
