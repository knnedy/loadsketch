import { describe, expect, it } from "vitest";
import { linkStates, systemOf } from "./numerals";

const four = systemOf("4");

describe("numerals", () => {
  it("puts the digits side by side", () => {
    const { parts, links, starts } = systemOf("404");
    expect(parts).toHaveLength(16);
    expect(starts).toEqual([0, 3, 5, 11, 14]);
    expect(Math.max(...links.flatMap(({ from, to }) => [from, to]))).toBe(15);
  });

  it("flows everywhere while everything is up", () => {
    for (const code of ["404", "500"]) {
      expect(new Set(linkStates(systemOf(code), new Set()))).toEqual(new Set(["flows"]));
    }
  });

  it("loses traffic at a part that is down, and leaves what follows idle", () => {
    expect(linkStates(four, new Set([1]))).toEqual(["lost", "idle", "flows", "flows"]);
    expect(linkStates(four, new Set([2]))).toEqual(["flows", "lost", "lost", "idle"]);
  });

  it("finds the other way round a loop", () => {
    const states = linkStates(systemOf("0"), new Set([1]));
    expect(states).toEqual(["lost", "idle", "idle", "flows", "flows", "flows"]);
  });
});
