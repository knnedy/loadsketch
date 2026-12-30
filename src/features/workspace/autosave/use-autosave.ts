"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { useRunApi } from "@/features/run/run-provider";
import { settingsOf } from "@/features/run/store/run-store";
import { sanitizeRunSettings } from "@/lib/simulation/run-settings";
import { prepareSave } from "@/lib/topology/io";
import type { SavedTopology } from "../actions/save-actions";
import {
  createAutosaver,
  type SaveOutcome,
  type SaveStatus,
} from "./autosaver";
import type { SavePlace } from "./place";

interface Controls {
  retry: () => void;
  loadNewer: () => Promise<void>;
  keepMine: () => Promise<void>;
}

// The same diagram always gives the same text, whatever order its keys were
// stored in.
function fingerprint({ nodes, edges, run }: Omit<SavedTopology, "version">) {
  const prepared = prepareSave(nodes, edges);
  if (!prepared.ok) return null;
  const { profile, outages, design } = sanitizeRunSettings(run);
  const sorted = [...outages].sort((a, b) => (a.id < b.id ? -1 : 1));
  return JSON.stringify([prepared.topology, profile, sorted, design]);
}

export function useAutosave(place: SavePlace, initialVersion: number) {
  const storeApi = useTopologyStoreApi();
  const runApi = useRunApi();
  const [state, setState] = useState<{
    status: SaveStatus;
    message: string | null;
  }>({ status: "saved", message: null });
  const controls = useRef<Controls | null>(null);
  // The version this tab's diagram is based on. The page can re-render with a
  // newer one, which must not count until its diagram is loaded too.
  const version = useRef(initialVersion);

  useEffect(() => {
    let disposed = false;
    // Saves that were sent but whose answer never came back.
    let unconfirmed: string[] = [];

    async function save(): Promise<SaveOutcome> {
      const { nodes, edges } = storeApi.getState();
      const prepared = prepareSave(nodes, edges);
      if (!prepared.ok) return { kind: "blocked", message: prepared.message };

      const run = settingsOf(runApi.getState());
      const earlier = unconfirmed;
      unconfirmed = [...earlier, fingerprint({ nodes, edges, run }) ?? ""];
      const send = () =>
        place.save(prepared.topology, run, version.current);
      let result = await send();

      // The newer version may be our own save whose answer was lost.
      if (!result.ok && result.error === "conflict" && earlier.length > 0) {
        const latest = await place.load();
        if (latest.ok && earlier.includes(fingerprint(latest) ?? "")) {
          version.current = latest.version;
          result = await send();
        }
      }
      unconfirmed = [];

      if (result.ok) {
        version.current = result.version;
        return { kind: "ok" };
      }
      if (result.error === "unauthorized") return { kind: "unauthorized" };
      if (result.error === "conflict") return { kind: "conflict" };
      if (result.error === "blocked") {
        return { kind: "blocked", message: result.message };
      }
      return { kind: "rejected" };
    }

    const autosaver = createAutosaver({
      save,
      onStatus: (status, message) => {
        if (!disposed) setState({ status, message });
      },
    });

    // The undo history only advances on real edits: selection and
    // measurement changes are excluded, and a drag commits once on drop.
    const unsubscribe = storeApi.temporal.subscribe((next, previous) => {
      if (
        next.pastStates !== previous.pastStates ||
        next.futureStates !== previous.futureStates
      ) {
        autosaver.edited();
      }
    });

    const unsubscribeRun = runApi.subscribe((next, previous) => {
      if (next.load !== previous.load || next.outages !== previous.outages || next.design !== previous.design) {
        autosaver.edited();
      }
    });

    function adopt(latest: SavedTopology) {
      runApi.getState().loadSettings(latest.run);
      storeApi.getState().replaceTopology(latest.nodes, latest.edges);
      version.current = latest.version;
      autosaver.markSaved();
    }

    // Another tab may have saved, or Back may have restored an old page. With
    // nothing unsaved here, the newer copy is simply shown.
    async function refresh() {
      if (autosaver.hasUnsavedWork()) return;
      try {
        const current = await place.check();
        if (!current.ok || current.version === version.current) return;
        const latest = await place.load();
        if (!latest.ok || disposed || autosaver.hasUnsavedWork()) return;
        adopt(latest);
        storeApi.temporal.getState().clear();
        autosaver.markSaved();
      } catch {
        // Offline: the next save or focus finds out.
      }
    }

    controls.current = {
      retry: () => void autosaver.flush(),
      loadNewer: async () => {
        const latest = await place.load();
        if (latest.ok && !disposed) adopt(latest);
      },
      keepMine: async () => {
        const current = await place.check();
        if (!current.ok || disposed) return;
        version.current = current.version;
        autosaver.resume();
      },
    };

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") void autosaver.flush();
    }
    function handleFocus() {
      autosaver.focused();
      void refresh();
    }
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (autosaver.hasUnsavedWork()) event.preventDefault();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("beforeunload", handleBeforeUnload);
    void refresh();

    return () => {
      unsubscribe();
      unsubscribeRun();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      disposed = true;
      autosaver.dispose();
    };
  }, [place, storeApi, runApi]);

  const retry = useCallback(() => controls.current?.retry(), []);
  const loadNewer = useCallback(async () => controls.current?.loadNewer(), []);
  const keepMine = useCallback(async () => controls.current?.keepMine(), []);

  return { ...state, retry, loadNewer, keepMine };
}
