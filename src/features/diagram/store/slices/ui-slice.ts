import type { StateCreator } from "zustand";
import type { TopologyState, UiSlice } from "../types";

export const createUiSlice: StateCreator<
  TopologyState & UiSlice,
  [["temporal", unknown]],
  [],
  UiSlice
> = (set, get) => ({
  activePanel: null,
  openPanel: (panel) => set({ activePanel: panel }),
  closePanel: () => set({ activePanel: null }),
  togglePanel: (panel) =>
    set({ activePanel: get().activePanel === panel ? null : panel }),
});
