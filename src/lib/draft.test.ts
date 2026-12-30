import { describe, expect, it } from "vitest";
import {
  hasWork,
  keepCopy,
  newDraft,
  readDraft,
  removeDraft,
  renameDraft,
  saveDraft,
  startDraft,
} from "./draft";
import { STEADY } from "./simulation/load-profile";
import { sample } from "./topology/sample";

function browser({ full = false } = {}) {
  const values = new Map<string, string>();
  return {
    values,
    full,
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) {
      if (this.full) throw new Error("QuotaExceededError");
      values.set(key, value);
    },
    removeItem: (key: string) => void values.delete(key),
  };
}

const run = { profile: STEADY, outages: [], goal: { percent: 99, ms: 300 } };
const nodes = [...sample.nodes];
const work = { nodes, edges: sample.edges, run };

function read(storage: ReturnType<typeof browser>) {
  const found = readDraft(storage);
  if (found?.kind !== "draft") throw new Error("Expected a draft");
  return found.draft;
}

describe("a design kept in the browser", () => {
  it("is not there until something is saved", () => {
    expect(readDraft(browser())).toBeNull();
  });

  it("comes back as it was saved", () => {
    const storage = browser();
    const saved = saveDraft(work, 0, storage);
    expect(saved.ok).toBe(true);
    const draft = read(storage);
    expect(draft.nodes).toHaveLength(nodes.length);
    expect(draft.run).toEqual(run);
    expect(saved.ok && saved.version).toBe(draft.version);
    expect(hasWork(draft)).toBe(true);
  });

  it("refuses a save that started from an older copy", () => {
    const storage = browser();
    const first = saveDraft(work, 0, storage);
    if (!first.ok) throw new Error();
    expect(saveDraft(work, first.version, storage).ok).toBe(true);
    expect(saveDraft(work, first.version, storage)).toEqual({ ok: false, error: "conflict" });
    expect(saveDraft(work, 0, storage)).toEqual({ ok: false, error: "conflict" });
  });

  it("does not come back after it was moved to an account", () => {
    const storage = browser();
    const saved = saveDraft(work, 0, storage);
    if (!saved.ok) throw new Error();
    removeDraft(read(storage).id, storage);
    expect(saveDraft(work, saved.version, storage)).toEqual({ ok: false, error: "gone" });
    expect(readDraft(storage)).toBeNull();
  });

  it("never gives a new design the version of an old one", () => {
    const storage = browser();
    const saved = saveDraft(work, 0, storage);
    startDraft(newDraft("Another", work, read(storage)), storage);
    expect(read(storage).version).toBeGreaterThan(saved.ok ? saved.version : Infinity);
  });

  it("does not undo a save when it is started twice", () => {
    const storage = browser();
    const draft = newDraft("Example", work, null);
    startDraft(draft, storage);
    saveDraft({ ...work, nodes: [], edges: [] }, draft.version, storage);
    startDraft(draft, storage);
    expect(read(storage).nodes).toHaveLength(0);
  });

  it("has a new id with every save, so only the same content shares one", () => {
    const storage = browser();
    const first = saveDraft(work, 0, storage);
    const { id } = read(storage);
    expect(read(storage).id).toBe(id);
    saveDraft(work, first.ok ? first.version : 0, storage);
    expect(read(storage).id).not.toBe(id);
    removeDraft(id, storage);
    expect(readDraft(storage)).not.toBeNull();
  });

  it("keeps its name, also one given before the first save", () => {
    const storage = browser();
    renameDraft("Checkout", storage);
    expect(read(storage)).toMatchObject({ name: "Checkout", version: 0 });
    expect(saveDraft(work, 0, storage).ok).toBe(true);
    expect(read(storage).name).toBe("Checkout");
  });

  it("counts an example as work only once it was changed", () => {
    const storage = browser();
    startDraft(newDraft("Example", work, null), storage);
    const { version } = read(storage);
    expect(hasWork(read(storage))).toBe(false);
    saveDraft(work, version, storage);
    expect(hasWork(read(storage))).toBe(true);
    expect(hasWork(null)).toBe(false);
  });

  it("says when the browser has no room, and keeps the last copy", () => {
    const storage = browser();
    const saved = saveDraft(work, 0, storage);
    storage.full = true;
    const { version } = read(storage);
    expect(saveDraft({ ...work, nodes: [] , edges: [] }, version, storage)).toEqual({ ok: false, error: "storage" });
    expect(read(storage).version).toBe(saved.ok && saved.version);
  });

  it("hands over text it can't read instead of dropping it", () => {
    for (const text of ["{", '{"nodes":[{}],"edges":[]}']) {
      const storage = browser();
      storage.values.set("loadsketch:design", text);
      expect(readDraft(storage)).toEqual({ kind: "unreadable", text });
    }
  });

  it("keeps a copy of someone's design as work", () => {
    const storage = browser();
    startDraft(newDraft("Example", work, null), storage);
    expect(keepCopy("Shop", work, null, storage)).toEqual({ ok: true });
    expect(read(storage).name).toBe("Shop");
    expect(hasWork(read(storage))).toBe(true);
  });

  it("copies over other work only when that was the work asked about", () => {
    const storage = browser();
    const { version } = (keepCopy("Mine", work, null, storage), read(storage));
    const asked = keepCopy("Shop", work, null, storage);
    if (asked.ok || asked.error !== "taken") throw new Error("Expected to be asked");
    expect(asked.name).toBe("Mine");
    expect(read(storage).name).toBe("Mine");

    saveDraft(work, version, storage);
    expect(keepCopy("Shop", work, asked.key, storage)).toMatchObject({ error: "taken" });

    const again = keepCopy("Shop", work, null, storage);
    if (again.ok || again.error !== "taken") throw new Error("Expected to be asked");
    const before = read(storage).version;
    expect(keepCopy("Shop", work, again.key, storage)).toEqual({ ok: true });
    expect(read(storage).name).toBe("Shop");
    expect(read(storage).version).toBeGreaterThan(before);
  });

  it("replaces a copy without asking as long as nobody changed it", () => {
    const storage = browser();
    keepCopy("Example", { ...work, untouched: true }, null, storage);
    expect(hasWork(read(storage))).toBe(false);
    expect(keepCopy("Shop", work, null, storage)).toEqual({ ok: true });
    expect(hasWork(read(storage))).toBe(true);
  });

  it("asks before copying over a damaged design, and says when there is no room", () => {
    const storage = browser();
    storage.values.set("loadsketch:design", "{");
    expect(keepCopy("Shop", work, null, storage)).toEqual({ ok: false, error: "taken", key: "{", name: null });
    expect(keepCopy("Shop", work, "{", storage)).toEqual({ ok: true });
    const full = browser({ full: true });
    expect(keepCopy("Shop", work, null, full)).toEqual({ ok: false, error: "storage" });
  });

  it("only takes known fields", () => {
    const storage = browser();
    saveDraft(work, 0, storage);
    const raw = JSON.parse(storage.values.get("loadsketch:design")!);
    storage.values.set("loadsketch:design", JSON.stringify({ ...raw, id: "x", name: 7, version: "9", extra: 1 }));
    const draft = read(storage);
    expect(draft).not.toHaveProperty("extra");
    expect(draft.name).toBe("Untitled project");
    expect(draft.version).toBe(0);
    expect(draft.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});
