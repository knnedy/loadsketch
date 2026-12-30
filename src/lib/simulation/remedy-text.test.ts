import { describe, expect, it } from "vitest";
import { resolveNode } from "./presets";
import type { Remedy } from "./remedies";
import { isEnough, remedyText } from "./remedy-text";

const node = resolveNode({ id: "db", preset: "database", defaults: { oneWriter: true }, overrides: { capacity: 300 } });
const says = (remedy: Remedy, more: Partial<Parameters<typeof remedyText>[1]> = {}) =>
  remedyText(remedy, { node, nameOf: () => "Sessions", ...more });

describe("what the choices for a full database say", () => {
  it.each<[Remedy, string, string]>([
    [{ kind: "machine", key: "capacity", size: 1500 }, "A bigger machine", "Handles 1,500/s, was 300/s. Nothing else has to change."],
    [{ kind: "copies", count: 3, writes: 0.05 }, "Read copies", "2 more, for reading only. They can be a moment behind."],
    [{ kind: "caching", cache: "c", was: 0.8, hits: 0.9, most: 0.94 }, "More caching", "Sessions answers 90% itself, was 80%. Answers can be a little old."],
    [{ kind: "cache", hits: 0.8, most: 0.94, links: [] }, "A cache in front of it", "Redis answers 80% itself. Answers can be a little old."],
  ])("what helps: %o", (remedy, label, text) => {
    expect(isEnough(remedy)).toBe(true);
    expect(says(remedy)).toEqual({ label, says: text });
  });

  it.each<[Remedy, string]>([
    [{ kind: "copies", count: null, writes: 0.63 }, "Not enough. 63% of what it gets writes, and every copy has to do all of that."],
    [{ kind: "copies", count: null, writes: 0.02 }, "Not enough, even with 15 of them."],
    [{ kind: "cache", hits: null, most: 0, links: [] }, "No use here. It is asked to store things, not to look them up."],
    [{ kind: "caching", cache: "c", was: 0.8, hits: null, most: 0.86 }, "Not enough, even if Sessions answers nearly all the reading. The writing still gets here."],
    [{ kind: "machine", key: "capacity", size: null }, "Not enough, whatever its size."],
  ])("why something doesn't: %o", (remedy, text) => {
    expect(isEnough(remedy)).toBe(false);
    expect(says(remedy).says).toBe(text);
  });

  it("says what grows along, and what is in the way after that", () => {
    const bigger: Remedy = { kind: "machine", key: "capacity", size: 1500 };
    expect(says(bigger, { along: ["API"] }).says).toBe("Handles 1,500/s, was 300/s. API grows with it.");
    expect(says(bigger, { along: ["API", "Queue"] }).says).toBe("Handles 1,500/s, was 300/s. 2 others grow with it.");
    const never: Remedy = { ...bigger, size: null };
    expect(says(never, { stuck: "x", nameOf: () => "Stripe" }).says).toBe("Not enough by itself. After that, Stripe is in the way.");
    expect(says(never, { stuck: "db" }).says).toBe("Not enough, whatever its size.");
  });

  it("knows what can't have copies or a machine of its own", () => {
    expect(says({ kind: "copies", count: null, writes: 1 }, { alone: true }).says).toContain("one file on one machine");
    expect(says({ kind: "machine", key: "capacity", size: 900 }, { hosted: true })).toEqual({
      label: "A higher limit",
      says: "Handles 900/s, was 300/s. You ask the provider for it.",
    });
  });
});
