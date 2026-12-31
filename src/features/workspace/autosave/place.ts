import { renameProject } from "@/features/projects/actions/project-actions";
import { readDraft, renameDraft, saveDraft } from "@/lib/draft";
import type { RunSettings } from "@/lib/simulation/run-settings";
import type { InitialTopology } from "@/lib/topology/types";
import {
  checkVersion,
  loadTopology,
  saveTopology,
  type SavedTopology,
  type SaveResult,
} from "../actions/save-actions";

type Missing = { ok: false; error: "unauthorized" | "not_found" };

// Where a diagram is kept: in an account, or only in this browser. Autosave
// works the same way with both.
export interface SavePlace {
  // What the status says once everything is saved.
  saved: string;
  save: (
    topology: InitialTopology,
    run: RunSettings,
    baseVersion: number,
  ) => Promise<SaveResult | { ok: false; error: "blocked"; message: string }>;
  load: () => Promise<({ ok: true } & SavedTopology) | Missing>;
  check: () => Promise<{ ok: true; version: number } | Missing>;
  rename: (name: string) => Promise<{ ok: boolean }>;
}

export const accountPlace = (projectId: string): SavePlace => ({
  saved: "Saved",
  save: (topology, run, baseVersion) =>
    saveTopology(projectId, topology, run, baseVersion),
  load: () => loadTopology(projectId),
  check: () => checkVersion(projectId),
  rename: (name) => renameProject(projectId, name),
});

const WHY = {
  gone: "This design is no longer kept in this browser. If you signed in, it is in your projects. To keep this copy, export it as a file.",
  storage:
    "This browser has no room for the design, or doesn’t allow sites to keep anything. Export it as a file to keep your latest changes.",
};

const stored = () => {
  const found = readDraft();
  return found?.kind === "draft" ? found.draft : null;
};

export const browserPlace: SavePlace = {
  saved: "Saved in this browser",
  async save({ nodes, edges }, run, baseVersion) {
    const result = saveDraft({ nodes, edges, run }, baseVersion);
    if (result.ok || result.error === "conflict") {
      return result as SaveResult;
    }
    return { ok: false, error: "blocked", message: WHY[result.error] };
  },
  async load() {
    const draft = stored();
    return draft ? { ok: true, ...draft } : { ok: false, error: "not_found" };
  },
  async check() {
    const draft = stored();
    return draft
      ? { ok: true, version: draft.version }
      : { ok: false, error: "not_found" };
  },
  async rename(name) {
    return { ok: renameDraft(name) };
  },
};
