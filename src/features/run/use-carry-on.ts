"use client";

import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import type { CarryOn } from "@/lib/simulation/carry-on";
import { formatLatency } from "@/lib/simulation/latency-display";
import { inputTextOf, useRun, useRunApi } from "./run-provider";

// A slow call that nobody may have to wait for, once the engine has tried it.
export const useCarryOn = () => useRun((s) => (s.carryOn?.run === s.run ? s.carryOn.found : null));

export function useCarryOnWithout() {
  const { edit } = useDiagram();
  const topology = useTopologyStoreApi();
  const store = useRunApi();
  return ({ link, from, to, before, after }: CarryOn) => {
    const { names, setMessage } = store.getState();
    edit(`carry-on:${link}`, () => topology.getState().updateEdgeStyle(link, "async"));
    setMessage({
      changed: true,
      input: inputTextOf(topology),
      text: `${names.get(from)} carries on without ${names.get(to)}. The slowest 1% now takes ${formatLatency(after)}, was ${formatLatency(before)}.`,
      says: new Map([[to, "Nobody waits for it"]]),
    });
  };
}
