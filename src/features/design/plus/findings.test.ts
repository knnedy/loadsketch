import { describe, expect, it } from "vitest";
import { inputOf, recordRun, sceneLinks, spikeOf, type RunInput } from "../scene";
import { comfortableCapacity, findingsOf } from "./findings";
import { isPart, startingNodes } from "./system";

const nodes = startingNodes(false).filter(isPart);
const input = inputOf(nodes, sceneLinks);
const labels = new Map(nodes.map((node) => [node.id, node.data.label]));
const find = (from: RunInput, factor = 3) => {
  const run = recordRun(from, spikeOf(factor));
  return { run, ...findingsOf(run, labels) };
};
const withConfig = (id: string, config: object) => ({
  ...input,
  parts: input.parts.map((part) =>
    part.id === id ? { ...part, config: { ...part.config, ...config } } : part,
  ),
});

describe("findings", () => {
  it("says what broke first and why, in numbers from the run", () => {
    const { problem, run } = find(input);
    expect(problem!.title).toBe("PostgreSQL runs out of room at 1:04");
    expect(problem!.why).toBe(
      "It gets up to 600/s but can handle 300/s. The 1K requests it can keep waiting filled up in 4 seconds.",
    );
    const at = (second: number) => run.frames[second - 1].nodes.db;
    expect(at(60).offered).toBeLessThanOrEqual(300);
    expect(at(61).offered).toBeGreaterThan(300);
    expect(at(problem!.second).dropped).toBeGreaterThan(0);
  });

  it("notes the backlog and what is close to its limit", () => {
    const { notes, run } = find(input);
    expect(notes.map((note) => note.id)).toEqual(["orders", "api", "worker"]);
    const [orders, api] = notes;
    expect(orders.text).toMatch(/^Up to [\d.]+K waiting$/);
    expect(api.text).toBe("88% busy at most");
    const queues = run.frames.map((frame) => frame.nodes.orders.queue);
    expect(queues[orders.second - 1]).toBe(Math.max(...queues));
  });

  it("explains a component with no waiting line", () => {
    const { problem } = find(input, 6);
    expect(problem!.id).toBe("api");
    expect(problem!.why).toMatch(/no waiting line/);
  });

  it("lists later failures before warnings", () => {
    const { notes } = find(input, 6);
    expect(notes[0]).toMatchObject({ id: "db", tone: "hot" });
  });

  it("finds no problem once everything has room", () => {
    const fixed = find(withConfig("db", { capacity: 700 }));
    expect(fixed.problem).toBeNull();
    expect(fixed.lost).toBe(0);
    expect(fixed.answered).toBe(1);
  });

  it("suggests a size with room to spare", () => {
    const capacity = comfortableCapacity("db", input, spikeOf(3))!;
    const { problem, notes, run } = find(withConfig("db", { capacity }));
    expect(problem).toBeNull();
    expect(notes.map((note) => note.id)).not.toContain("db");
    const busiest = Math.max(
      ...run.frames.map((frame) => frame.nodes.db.utilization),
    );
    expect(busiest).toBeGreaterThan(0.6);
    expect(busiest).toBeLessThan(0.8);
  });

  it("stays quiet when there is nothing to run", () => {
    expect(find({ parts: [], links: [] })).toMatchObject({
      problem: null,
      notes: [],
    });
  });
});

describe.each([false, true])("the starting layout, tall: %s", (tall) => {
  it("keeps every component inside its area and apart from the others", () => {
    const all = startingNodes(tall);
    const areas = new Map(all.map((node) => [node.id, node]));
    const boxes = all.filter(isPart).map((node) => {
      const parent = node.parentId ? areas.get(node.parentId)! : null;
      const width = node.data.preset === "client" ? 168 : 216;
      if (parent) {
        const style = parent.style as { width: number; height: number };
        expect(node.position.x + width).toBeLessThanOrEqual(style.width);
        expect(node.position.y + 132).toBeLessThanOrEqual(style.height);
      }
      return {
        x: node.position.x + (parent?.position.x ?? 0),
        y: node.position.y + (parent?.position.y ?? 0),
        width,
      };
    });
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach((b) => {
        const apart =
          a.x + a.width < b.x ||
          b.x + b.width < a.x ||
          a.y + 132 < b.y ||
          b.y + 132 < a.y;
        expect(apart).toBe(true);
      }),
    );
  });
});
