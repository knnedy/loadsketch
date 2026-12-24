import type { StateCreator } from "zustand";
import type { TopologyState, ViewSlice } from "../types";

export const createViewSlice: StateCreator<
  TopologyState,
  [["temporal", unknown]],
  [],
  ViewSlice
> = (set, get) => ({
  showMiniMap: false,
  toggleMiniMap: () => set({ showMiniMap: !get().showMiniMap }),
  snapToGrid: false,
  toggleSnapToGrid: () => set({ snapToGrid: !get().snapToGrid }),
});
