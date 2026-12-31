import { readSetting, removeSetting, writeSetting, type SettingStorage } from "./local-settings";
import { sanitizeRunSettings, type RunSettings } from "./simulation/run-settings";
import { validateTopology } from "./topology/io";
import type { AppEdge, AppNode } from "./topology/types";
import { isUuid, normalizeProjectName } from "./utils";

// The one design someone without an account has. It lives in their browser.
export interface Draft {
  // A new one with every save. Moving the same content to an account twice
  // finds the same project, and newer content never does.
  id: string;
  name: string;
  nodes: AppNode[];
  edges: AppEdge[];
  run: RunSettings;
  // Goes up with every save, so a tab can tell its copy is out of date.
  version: number;
  // An example nobody has changed yet. It can be replaced without asking.
  untouched?: boolean;
}

export type Work = Pick<Draft, "nodes" | "edges" | "run">;
export type Found = { kind: "draft"; draft: Draft } | { kind: "unreadable"; text: string };
export type DraftSave =
  | { ok: true; version: number }
  | { ok: false; error: "conflict" | "gone" | "storage" };

export type CopyResult =
  | { ok: true }
  // The name is null when the design there can't be read.
  | { ok: false; error: "taken"; key: string; name: string | null }
  | { ok: false; error: "storage" };

const KEY = "design";
const UNNAMED = "Untitled project";
const NOTHING: Work = { nodes: [], edges: [], run: sanitizeRunSettings(null) };

// The clock keeps versions apart even after a design was removed.
const after = (version: number) => Math.max(version + 1, Date.now());

function parse(text: string): Draft {
  const raw = JSON.parse(text) as Record<string, unknown>;
  const { nodes, edges } = validateTopology({ nodes: raw.nodes, edges: raw.edges });
  return {
    id: isUuid(raw.id) ? raw.id : crypto.randomUUID(),
    name: normalizeProjectName(raw.name) ?? UNNAMED,
    nodes,
    edges,
    run: sanitizeRunSettings(raw.run, new Set(nodes.map((node) => node.id))),
    version: Number.isSafeInteger(raw.version) ? (raw.version as number) : 0,
    ...(raw.untouched === true ? { untouched: true } : {}),
  };
}

// Null when there is none, or when the browser doesn't allow storage.
export function readDraft(storage?: SettingStorage): Found | null {
  let text: string | null;
  try {
    text = readSetting(KEY, storage);
  } catch {
    return null;
  }
  if (text === null) return null;
  try {
    return { kind: "draft", draft: parse(text) };
  } catch {
    return { kind: "unreadable", text };
  }
}

const draftIn = (storage?: SettingStorage) => {
  const found = readDraft(storage);
  return found?.kind === "draft" ? found.draft : null;
};

function write(draft: Draft, storage?: SettingStorage): boolean {
  try {
    writeSetting(KEY, JSON.stringify(draft), storage);
    return true;
  } catch {
    return false;
  }
}

// `version` is the one the work started from, or 0 for a new design.
export function saveDraft(work: Work, version: number, storage?: SettingStorage): DraftSave {
  const current = draftIn(storage);
  if (!current && version > 0) return { ok: false, error: "gone" };
  if ((current?.version ?? 0) !== version) return { ok: false, error: "conflict" };
  const next = after(version);
  const saved = write(
    { ...work, id: crypto.randomUUID(), name: current?.name ?? UNNAMED, version: next },
    storage,
  );
  return saved ? { ok: true, version: next } : { ok: false, error: "storage" };
}

export const newDraft = (name: string, work: Work, replacing: Draft | null): Draft => ({
  ...work,
  id: crypto.randomUUID(),
  name,
  version: after(replacing?.version ?? 0),
  untouched: true,
});

// Replaces whatever is there, so ask first when it has work in it. Starting
// twice doesn't undo what was saved in between.
export function startDraft(draft: Draft, storage?: SettingStorage) {
  if ((draftIn(storage)?.version ?? 0) < draft.version) write(draft, storage);
}

// Work already there is only replaced when `replacing` is its key, which is what
// the first try gives back to ask about. An `untouched` copy can be replaced later
// without asking.
export function keepCopy(
  name: string,
  { untouched = false, ...work }: Work & { untouched?: boolean },
  replacing: string | null,
  storage?: SettingStorage,
): CopyResult {
  const found = readDraft(storage);
  const draft = found?.kind === "draft" ? found.draft : null;
  const key = found?.kind === "unreadable" ? found.text : hasWork(draft) ? draft.id : null;
  if (key !== null && key !== replacing) {
    return { ok: false, error: "taken", key, name: draft?.name ?? null };
  }
  const { untouched: _, ...copy } = newDraft(name, work, draft);
  return write(untouched ? { ...copy, untouched } : copy, storage) ? { ok: true } : { ok: false, error: "storage" };
}

export function renameDraft(name: string, storage?: SettingStorage): boolean {
  const current = draftIn(storage) ?? { ...NOTHING, version: 0 };
  return write({ ...current, id: crypto.randomUUID(), name }, storage);
}

// Only the copy with this id: another tab may have saved a newer one since.
export function removeDraft(id: string, storage?: SettingStorage) {
  if (draftIn(storage)?.id === id) removeSetting(KEY, storage);
}

export function discardDraft(storage?: SettingStorage) {
  removeSetting(KEY, storage);
}

export const hasWork = (draft: Draft | null): draft is Draft =>
  !!draft && draft.nodes.length > 0 && !draft.untouched;
