"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { prepareSave } from "@/lib/topology/io";
import { saveTopology } from "../actions/save-actions";
import {
  createAutosaver,
  type SaveOutcome,
  type SaveStatus,
} from "./autosaver";

export function useAutosave(projectId: string) {
  const storeApi = useTopologyStoreApi();
  const [state, setState] = useState<{
    status: SaveStatus;
    message: string | null;
  }>({ status: "saved", message: null });
  const retryRef = useRef<() => void>(() => {});

  useEffect(() => {
    async function save(): Promise<SaveOutcome> {
      const { nodes, edges } = storeApi.getState();
      const prepared = prepareSave(nodes, edges);
      if (!prepared.ok) return { kind: "blocked", message: prepared.message };
      const result = await saveTopology(projectId, prepared.topology);
      if (result.ok) return { kind: "ok" };
      return result.error === "unauthorized"
        ? { kind: "unauthorized" }
        : { kind: "rejected" };
    }

    const autosaver = createAutosaver({
      save,
      onStatus: (status, message) => setState({ status, message }),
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

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") void autosaver.flush();
    }
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (autosaver.hasUnsavedWork()) event.preventDefault();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", autosaver.focused);
    window.addEventListener("beforeunload", handleBeforeUnload);
    retryRef.current = () => void autosaver.flush();

    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", autosaver.focused);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      autosaver.dispose();
    };
  }, [projectId, storeApi]);

  const retry = useCallback(() => retryRef.current(), []);

  return { ...state, retry };
}
