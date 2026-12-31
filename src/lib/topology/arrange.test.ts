import { describe, expect, it } from "vitest";
import { arrange, arrangementsFor, type Item } from "./arrange";

const card = (id: string, x: number, y: number): Item => ({ id, x, y, width: 176, height: 104 });

describe("lining up", () => {
  it("uses the line most of them are on already", () => {
    const done = arrange([card("a", 0, 0), card("b", 240, 0), card("c", 480, 37)], "row");
    expect([...done.values()].map(({ y }) => y)).toEqual([0, 0, 0]);
    expect([...done.values()].map(({ x }) => x)).toEqual([0, 240, 480]);
  });

  it("goes by the middle when they differ in height", () => {
    const note = { id: "n", x: 400, y: 0, width: 240, height: 204 };
    expect(arrange([card("a", 0, 0), note], "row").get("n")).toEqual({ x: 400, y: -50 });
  });

  it("puts a stack next to each other instead of on top of each other", () => {
    const stack = [card("a", 0, 0), card("b", 0, 184), card("c", 0, 368)];
    const done = arrange(stack, "row");
    expect(done.get("a")).toEqual({ x: 0, y: 184 });
    expect(done.get("b")).toEqual({ x: 240, y: 184 });
    expect(done.get("c")).toEqual({ x: 480, y: 184 });
    expect(arrange([card("a", 0, 0), card("b", 240, 0)], "column").get("b")).toEqual({ x: 0, y: 184 });
  });
});

describe("spacing evenly", () => {
  it("keeps the first and the last where they are", () => {
    const done = arrange([card("a", 0, 0), card("b", 200, 0), card("c", 600, 0)], "across");
    expect([...done.values()].map(({ x }) => x)).toEqual([0, 300, 600]);
  });

  it("moves servers above each other as one", () => {
    const row = [card("lb", 0, 90), card("one", 200, 0), card("two", 210, 184), card("db", 800, 90)];
    const done = arrange(row, "across");
    expect(done.get("two")!.x - done.get("one")!.x).toBe(10);
    expect(done.get("db")).toEqual({ x: 800, y: 90 });
  });

  it("makes room when they overlap", () => {
    const done = arrange([card("a", 0, 0), card("b", 100, 0), card("c", 200, 0)], "across");
    expect([...done.values()].map(({ x }) => x)).toEqual([0, 200, 400]);
  });

  it("is only offered where there is something to even out", () => {
    const row = [card("a", 0, 0), card("b", 240, 0), card("c", 480, 0)];
    expect(arrangementsFor(row)).toEqual(["row", "column", "across"]);
    expect(arrangementsFor(row.slice(1))).toEqual(["row", "column"]);
    expect(arrangementsFor(row.slice(2))).toEqual([]);
    expect(arrangementsFor([card("a", 0, 0), card("b", 0, 184), card("c", 0, 368)])).toContain("down");
  });
});
