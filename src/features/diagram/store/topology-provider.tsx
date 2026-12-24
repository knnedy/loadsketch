"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { InitialTopology } from "@/lib/topology/types";
import type { TopologyState } from "./types";
import { createTopologyStore, type TopologyStore } from "./topology-store";

const TopologyStoreContext = createContext<TopologyStore | null>(null);

export function TopologyProvider({
  initialTopology,
  readOnly = false,
  children,
}: {
  initialTopology: InitialTopology;
  readOnly?: boolean;
  children: ReactNode;
}) {
  const [store] = useState(() =>
    createTopologyStore(initialTopology, readOnly),
  );

  return (
    <TopologyStoreContext.Provider value={store}>
      {children}
    </TopologyStoreContext.Provider>
  );
}

function useTopologyStoreContext(): TopologyStore {
  const store = useContext(TopologyStoreContext);
  if (!store) {
    throw new Error("useTopologyStore must be used within a TopologyProvider");
  }
  return store;
}

export function useTopologyStore<T>(selector: (state: TopologyState) => T): T {
  return useStore(useTopologyStoreContext(), selector);
}

export function useTopologyStoreApi(): TopologyStore {
  return useTopologyStoreContext();
}

export function useTopologyTemporalStore<T>(
  selector: (state: {
    undo: () => void;
    redo: () => void;
    pastStates: unknown[];
    futureStates: unknown[];
  }) => T,
): T {
  const store = useTopologyStoreContext();
  return useStore(store.temporal, selector);
}
