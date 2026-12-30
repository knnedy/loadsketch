import type { StateCreator } from "zustand";
import type { TopologyState, UiSlice } from "../types";

export const createUiSlice: StateCreator<
  TopologyState & UiSlice,
  [["temporal", unknown]],
  [],
  UiSlice
> = (set) => ({
  activePanel: null,
  openPanel: (panel) => set({ activePanel: panel }),
  closePanel: () => set({ activePanel: null }),
  library: null,
  openLibrary: (library) => set({ library }),
  writing: null,
  write: (id) => set({ writing: id }),
  placed: null,
  last: null,
  running: false,
  aside: new Set(),
  showRun: false,
  setShowRun: (showRun) => set({ showRun }),
  message: null,
  say: (text) => set({ message: text === null ? null : { text } }),
  drawAll: null,
});
