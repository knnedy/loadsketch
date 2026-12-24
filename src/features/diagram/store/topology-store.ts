import { createStore } from "zustand/vanilla";
import { temporal } from "zundo";
import type { InitialTopology } from "@/lib/topology/types";
import { createIdCounters } from "./id-counters";
import type { TopologyState } from "./types";
import { createAnnotationsSlice } from "./slices/annotations-slice";
import { createDiagramSlice } from "./slices/diagram-slice";
import { createEdgesSlice } from "./slices/edges-slice";
import { createNodesSlice } from "./slices/nodes-slice";
import { createSelectionSlice } from "./slices/selection-slice";
import { createUiSlice } from "./slices/ui-slice";
import { createViewSlice } from "./slices/view-slice";

// Shared with the canvas's drag-checkpoint logic, so both sides agree on
// how many history entries to retain.
export const HISTORY_LIMIT = 50;

export type TopologyStore = ReturnType<typeof createTopologyStore>;

export function createTopologyStore(
  initial: InitialTopology = { nodes: [], edges: [] },
  readOnly = false,
) {
  const counters = createIdCounters(initial.nodes);

  return createStore<TopologyState>()(
    temporal(
      (...args) => ({
        ...createNodesSlice(initial.nodes, counters)(...args),
        ...createEdgesSlice(initial.edges)(...args),
        ...createSelectionSlice(...args),
        ...createAnnotationsSlice(counters)(...args),
        ...createDiagramSlice(counters)(...args),
        ...createViewSlice(...args),
        ...createUiSlice(...args),
        readOnly,
      }),
      {
        limit: HISTORY_LIMIT,
        partialize: (state) => ({ nodes: state.nodes, edges: state.edges }),
        // Without this, zundo records a history entry on every `set`, even
        // ones that leave nodes and edges untouched (selection, minimap).
        equality: (past, current) =>
          past.nodes === current.nodes && past.edges === current.edges,
        // No handleSet override — drag-gesture coalescing is handled
        // explicitly by the canvas via pause/resume and a single manual
        // checkpoint, not by timing.
      },
    ),
  );
}
