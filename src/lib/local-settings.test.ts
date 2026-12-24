import { describe, expect, it } from "vitest";
import { readSetting, writeSetting } from "./local-settings";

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
    expect([...storage.values.keys()]).toEqual(["faultscape:view"]);
  });

  it("moves a setting saved under the old name", () => {
    const storage = fakeStorage({ "loadscape:view": "list" });
    expect(readSetting("view", storage)).toBe("list");
    expect(Object.fromEntries(storage.values)).toEqual({
      "faultscape:view": "list",
    });
  });

  it("prefers the new setting over an old one", () => {
    const storage = fakeStorage({
      "loadscape:view": "list",
      "faultscape:view": "grid",
    });
    expect(readSetting("view", storage)).toBe("grid");
  });

  it("still reads the old setting when it can't be moved", () => {
    const storage = fakeStorage({ "loadscape:view": "list" }, true);
    expect(readSetting("view", storage)).toBe("list");
    expect(storage.values.has("loadscape:view")).toBe(true);
  });
});
