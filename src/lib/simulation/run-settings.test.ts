import { describe, expect, it } from "vitest";
import { MAX_LOAD_FACTOR, STEADY } from "./load-profile";
import { sanitizeRunSettings } from "./run-settings";

const SPIKE = { kind: "spike", startS: 5, durationS: 10, factor: 4 };
const DEFAULTS = { profile: STEADY, down: [] };

describe("sanitizeRunSettings", () => {
  it("keeps valid settings", () => {
    const settings = { profile: SPIKE, down: ["a", "b"] };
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

  it("drops repeated faults and faults on missing nodes", () => {
    expect(
      sanitizeRunSettings({ down: ["a", "a", "gone"] }, new Set(["a"])).down,
    ).toEqual(["a"]);
  });
});
