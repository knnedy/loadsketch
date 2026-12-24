"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { RunSettings } from "@/lib/simulation/run-settings";
import {
  createSimulationStore,
  type SimulationState,
  type SimulationStore,
} from "./simulation-store";

const SimulationStoreContext = createContext<SimulationStore | null>(null);

export function SimulationProvider({
  initialRun,
  children,
}: {
  initialRun?: RunSettings;
  children: ReactNode;
}) {
  const [store] = useState(() => createSimulationStore(initialRun));

  return (
    <SimulationStoreContext.Provider value={store}>
      {children}
    </SimulationStoreContext.Provider>
  );
}

function useSimulationStoreContext(): SimulationStore {
  const store = useContext(SimulationStoreContext);
  if (!store) {
    throw new Error(
      "useSimulationStore must be used within a SimulationProvider",
    );
  }
  return store;
}

export function useSimulationStore<T>(
  selector: (state: SimulationState) => T,
): T {
  return useStore(useSimulationStoreContext(), selector);
}

export function useSimulationStoreApi(): SimulationStore {
  return useSimulationStoreContext();
}

// For components that also render outside the workspace, such as the shared
// viewer, where there is no run to show.
export function useOptionalSimulationStoreApi(): SimulationStore | null {
  return useContext(SimulationStoreContext);
}
