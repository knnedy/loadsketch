import { describe, expect, it } from "vitest";
import { MAX_LOAD_FACTOR, STEADY } from "./load-profile";
import { SECONDS, sanitizeRunSettings } from "./run-settings";

const SPIKE = { kind: "spike", startS: 5, durationS: 10, factor: 4 };
const DEFAULTS = { profile: STEADY, outages: [] };
const whole = (id: string) => ({ id, from: 0, until: SECONDS });

describe("sanitizeRunSettings", () => {
  it("keeps how slow something gets, within limits, and never with lost copies", () => {
    const read = (extra: object) => sanitizeRunSettings({ outages: [{ ...whole("a"), ...extra }] }).outages[0];
    expect(read({ slow: 5 })).toEqual({ ...whole("a"), slow: 5 });
    expect(read({ slow: 1e9 }).slow).toBe(100);
    for (const slow of [1, 0, -3, NaN, Infinity * 0, "5", null]) expect(read({ slow })).toEqual(whole("a"));
    expect(read({ slow: 5, copies: 1 })).toEqual({ ...whole("a"), copies: 1 });
  });

  it("keeps a goal, and has none when there isn't a proper one", () => {
    const goal = { percent: 99, ms: 300 };
    expect(sanitizeRunSettings({ goal })).toEqual({ ...DEFAULTS, goal });
    for (const wrong of [null, "x", { percent: 200, ms: 1 }]) {
      expect(sanitizeRunSettings({ goal: wrong })).not.toHaveProperty("goal");
    }
  });

  it("keeps valid settings", () => {
    const settings = {
      profile: SPIKE,
      outages: [{ id: "a", from: 30, until: 90 }, whole("b")],
    };
    expect(sanitizeRunSettings(settings)).toEqual(settings);
  });

  it.each([
    undefined,
    null,
    {},
    [],
    "x",
    { profile: { kind: "evil" }, down: "a" },
    { profile: { kind: "toString" } },
    { profile: [], down: [1, null, {}] },
    { outages: "a" },
    { outages: [1, null, {}, { id: "" }, { id: 4, from: 1, until: 2 }] },
  ])("falls back to the defaults for %j", (raw) => {
    expect(sanitizeRunSettings(raw)).toEqual(DEFAULTS);
  });

  it("clamps numbers, replaces wrong types and drops unknown fields", () => {
    expect(
      sanitizeRunSettings({
        profile: { ...SPIKE, startS: "9", factor: 1e9, html: "<b>" },
      }).profile,
    ).toEqual({ ...SPIKE, startS: 0, factor: MAX_LOAD_FACTOR });
    expect(
      sanitizeRunSettings({ profile: { kind: "constant", html: "<b>" } })
        .profile,
    ).toEqual(STEADY);
  });

  it("reads projects saved before outages had a start and end", () => {
    expect(sanitizeRunSettings({ down: ["a", "b"] }).outages).toEqual([
      whole("a"),
      whole("b"),
    ]);
  });

  it("keeps outages inside the run, and at least a second long", () => {
    const times = (from: unknown, until: unknown) => {
      const [outage] = sanitizeRunSettings({
        outages: [{ id: "a", from, until, html: "<b>" }],
      }).outages;
      return outage;
    };
    expect(times(-5, 1e9)).toEqual(whole("a"));
    expect(times("9", null)).toEqual(whole("a"));
    expect(times(90, 20)).toEqual({ id: "a", from: 90, until: 91 });
    expect(times(1e9, 1e9)).toEqual({
      id: "a",
      from: SECONDS - 1,
      until: SECONDS,
    });
  });

  it("drops repeated outages and those of missing nodes", () => {
    const outages = [whole("a"), { id: "a", from: 5, until: 9 }, whole("gone")];
    expect(sanitizeRunSettings({ outages }, new Set(["a"])).outages).toEqual([
      whole("a"),
    ]);
  });
});
