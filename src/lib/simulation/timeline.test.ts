import { describe, expect, it } from "vitest";
import type { Findings } from "./findings";
import { timelineOf } from "./timeline";

const quiet: Findings = { problem: null, lasting: null, calm: { title: "", why: "" }, notes: [], growth: null, answered: 1, lost: 0 };
const names: Record<string, string> = { api: "API", db: "PostgreSQL" };
const tell = (findings: Partial<Findings>, load: Parameters<typeof timelineOf>[1] = { kind: "constant" }) =>
  timelineOf({ ...quiet, ...findings }, load, 300, (id) => names[id]);
const problem = { id: "db", second: 66, cause: "full", title: "PostgreSQL runs out of room at 1:06", why: "", fix: null } as const;

describe("what happened, in order", () => {
  it("puts the traffic before what came of it", () => {
    const moments = tell(
      {
        problem,
        notes: [
          { target: { kind: "node", id: "api" }, second: 70, name: "API", text: "Refused 2K from 1:10", tone: "hot" },
          { target: { kind: "node", id: "api" }, second: 60, name: "Redis", text: "85% busy at most", tone: "warm" },
        ],
      },
      { kind: "spike", startS: 60, durationS: 60, factor: 3 },
    );
    expect(moments.map(({ second, title, text }) => [second, title, text])).toEqual([
      [60, "Traffic jumps to 3×", undefined],
      [60, "Redis", "85% busy at most"],
      [66, "PostgreSQL runs out of room", undefined],
      [70, "API", "Refused 2K"],
      [120, "Traffic is back to normal", undefined],
    ]);
  });

  it("says what is still overloaded, after what started it is over", () => {
    const lasting = { id: "db", second: 150, title: "", because: "Failed requests keep being tried again.", why: "", links: [] };
    const moments = tell({ problem, lasting }, { kind: "spike", startS: 60, durationS: 60, factor: 3 });
    expect(moments.map(({ second, title, text }) => [second, title, text]).slice(2)).toEqual([
      [120, "Traffic is back to normal", undefined],
      [150, "PostgreSQL is still overloaded", "Failed requests keep being tried again."],
    ]);
  });

  it("tells once what adding copies already says", () => {
    const growth = { id: "db", steps: [{ second: 66, tone: "hot", text: "Requests are lost." }, { second: 80, tone: "plain", text: "It adds 2 more." }] } as const;
    expect(tell({ problem, growth: { ...growth, steps: [...growth.steps] } }).map(({ text }) => text)).toEqual(["Requests are lost.", "It adds 2 more."]);
    expect(tell({ problem, growth: { id: "api", steps: [...growth.steps] } })).toHaveLength(3);
  });

  it("says how a climb goes, and nothing about what is after the end", () => {
    expect(tell({}, { kind: "ramp", startS: 30, durationS: 60, from: 1, to: 2.5 }).map(({ title }) => title)).toEqual(["Traffic starts to climb", "Traffic reaches 2.5×"]);
    expect(tell({}, { kind: "step", startS: 400, factor: 2 })).toEqual([]);
    expect(tell({}, { kind: "step", startS: 40, factor: 0.5 })[0].title).toBe("Traffic drops to 0.5×");
    expect(tell({})).toEqual([]);
  });
});
