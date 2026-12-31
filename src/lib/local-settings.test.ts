import { describe, expect, it } from "vitest";
import { readSetting, removeSetting, writeSetting } from "./local-settings";

function fakeStorage(entries: Record<string, string> = {}, full = false) {
  const values = new Map(Object.entries(entries));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (full) throw new Error("QuotaExceededError");
      values.set(key, value);
    },
    removeItem: (key: string) => void values.delete(key),
  };
}

describe("local settings", () => {
  it("returns null when nothing is saved", () => {
    expect(readSetting("view", fakeStorage())).toBeNull();
  });

  it("reads back what it wrote", () => {
    const storage = fakeStorage();
    writeSetting("view", "list", storage);
    expect(readSetting("view", storage)).toBe("list");
    expect([...storage.values.keys()]).toEqual(["surgescape:view"]);
  });

  it.each(["loadsketch", "faultscape", "loadscape"])("moves a setting saved as %s", (former) => {
    const storage = fakeStorage({ [`${former}:view`]: "list" });
    expect(readSetting("view", storage)).toBe("list");
    expect(Object.fromEntries(storage.values)).toEqual({
      "surgescape:view": "list",
    });
  });

  it("takes the newer of two old settings", () => {
    const storage = fakeStorage({ "loadscape:view": "list", "faultscape:view": "grid" });
    expect(readSetting("view", storage)).toBe("grid");
  });

  it("removes old copies as well, so nothing comes back", () => {
    const storage = fakeStorage({ "loadscape:view": "list", "faultscape:view": "grid" });
    removeSetting("view", storage);
    expect(readSetting("view", storage)).toBeNull();
  });

  it("prefers the new setting over an old one", () => {
    const storage = fakeStorage({
      "loadscape:view": "list",
      "surgescape:view": "grid",
    });
    expect(readSetting("view", storage)).toBe("grid");
  });

  it("still reads the old setting when it can't be moved", () => {
    const storage = fakeStorage({ "loadscape:view": "list" }, true);
    expect(readSetting("view", storage)).toBe("list");
    expect(storage.values.has("loadscape:view")).toBe(true);
  });
});
