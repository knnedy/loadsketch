import { addEdge, reconnectEdge } from "@xyflow/react";
import type { StateCreator } from "zustand";
import { newEdge } from "@/lib/topology/connection";
import { markersForDirection } from "@/lib/topology/markers";
import type { TopologyEdgeData, AppEdge } from "@/lib/topology/types";
import type {
  EdgeBreakerPatch,
  EdgeRetryPatch,
  EdgesSlice,
  TopologyState,
  TopologyTemporal,
} from "../types";

type EdgeConfigPatch = EdgeRetryPatch &
  EdgeBreakerPatch &
  Partial<Pick<TopologyEdgeData, "share">>;

// An undefined value removes the key, so stored data keeps only the values
// a user changed and every other connection uses the defaults.
function withEdgeConfig(
  data: TopologyEdgeData,
  patch: EdgeConfigPatch,
): TopologyEdgeData {
  const next: Record<string, unknown> = { ...data };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  return next as TopologyEdgeData;
}

export const createEdgesSlice =
  (
    initialEdges: AppEdge[],
  ): StateCreator<TopologyState, [["temporal", unknown]], [], EdgesSlice> =>
  (set, get, api) => ({
    edges: initialEdges,
    onEdgesChange: (changes) => {
      const temporal = (api.temporal as TopologyTemporal).getState();
      const cosmeticOnly = [...changes].every((c) => c.type === "select");
      const wasTracking = cosmeticOnly ? temporal.isTracking : false;
      if (cosmeticOnly && wasTracking) temporal.pause();
      set({ edges: changes.applyTo(get().edges) });
      if (cosmeticOnly && wasTracking) temporal.resume();
    },
    onConnect: (connection) => {
      set({ edges: addEdge<AppEdge>(newEdge(connection), get().edges) });
    },
    reconnectEdge: (oldEdge, newConnection) =>
      set({ edges: reconnectEdge(oldEdge, newConnection, get().edges) }),
    deleteEdge: (id) =>
      set({ edges: get().edges.filter((e) => e.id !== id) }),
    updateEdgeLabel: (id, label) =>
      set({
        edges: get().edges.map((e) =>
          e.id === id ? { ...e, data: { ...e.data!, label } } : e,
        ),
      }),
    updateEdgeStyle: (id, style) =>
      set({
        edges: get().edges.map((e) =>
          e.id === id ? { ...e, data: { ...e.data!, style } } : e,
        ),
      }),
    updateEdgeDirection: (id, direction) =>
      set({
        edges: get().edges.map((e) =>
          e.id === id
            ? {
                ...e,
                data: { ...e.data!, direction },
                ...markersForDirection(direction),
              }
            : e,
        ),
      }),
    updateEdgeShare: (id, share) =>
      set({
        edges: get().edges.map((e) =>
          e.id === id ? { ...e, data: withEdgeConfig(e.data!, { share }) } : e,
        ),
      }),
    updateEdgeRetry: (id, patch) =>
      set({
        edges: get().edges.map((e) =>
          e.id === id ? { ...e, data: withEdgeConfig(e.data!, patch) } : e,
        ),
      }),
    updateEdgeBreaker: (id, patch) =>
      set({
        edges: get().edges.map((e) =>
          e.id === id ? { ...e, data: withEdgeConfig(e.data!, patch) } : e,
        ),
      }),
  });
