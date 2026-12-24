"use client";

import { useCallback, useSyncExternalStore } from "react";
import { readSetting, writeSetting } from "@/lib/local-settings";

export type ViewMode = "grid" | "list";

const SETTING = "projects-view";
const CHANGE_EVENT = "faultscape:projects-view-change";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(CHANGE_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CHANGE_EVENT, listener);
  };
}

function read(): ViewMode {
  try {
    return readSetting(SETTING) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

export function useViewMode() {
  const view = useSyncExternalStore<ViewMode>(subscribe, read, () => "grid");

  const setView = useCallback((next: ViewMode) => {
    try {
      writeSetting(SETTING, next);
    } catch {
      return;
    } finally {
      window.dispatchEvent(new Event(CHANGE_EVENT));
    }
  }, []);

  return { view, setView };
}
