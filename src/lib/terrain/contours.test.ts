import { describe, expect, it } from "vitest";
import { contours, heightAt, type Hill } from "./contours";

const hill = (load: number): Hill => ({
  x: 200,
  y: 200,
  width: 160,
  height: 80,
  load,
});

const levelsOf = (hills: Hill[]) =>
  contours(hills, 600, 480)
    .filter((contour) => contour.path)
    .map((contour) => contour.level);

describe("contours", () => {
  it("makes a component as tall as its load", () => {
    expect(heightAt([hill(0.8)], 280, 240)).toBeCloseTo(0.8, 1);
    expect(heightAt([hill(3)], 280, 240)).toBeCloseTo(1, 1);
  });

  it("draws a ring only for the levels the load reaches", () => {
    expect(Math.max(...levelsOf([hill(0.55)]))).toBe(0.5);
    expect(Math.max(...levelsOf([hill(0.95)]))).toBe(0.9);
    expect(Math.max(...levelsOf([]))).toBeLessThanOrEqual(0.3);
  });

  it("falls away with distance", () => {
    const at = (x: number) => heightAt([hill(1)], x, 240);
    expect(at(280)).toBeGreaterThan(at(420));
    expect(at(420)).toBeGreaterThan(at(500));
  });
});
