"use client";

import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import type { Target } from "@/lib/simulation/findings";
import { isPart, lookOf } from "@/lib/topology/kinds";
import { inputTextOf, useRecorder, useRunApi } from "./run-provider";

// Shows a place in the diagram, and the moment something happened there.
export function useGoTo() {
  const { goTo } = useDiagram();
  const run = useRunApi();
  return (target: Target, second?: number) => {
    if (second) run.getState().seek(second);
    goTo(target);
  };
}

// Finds the size at which a component keeps up, and sets it: more copies for
// servers, more capacity for the rest. `watch` is where requests are refused.
export function useFix() {
  const { edit } = useDiagram();
  const topology = useTopologyStoreApi();
  const store = useRunApi();
  const recorder = useRecorder();

  return async (id: string, watch = id) => {
    const { graph, load, outages, setFixing, setMessage } = store.getState();
    const config = graph.nodes.find((node) => node.id === id);
    const part = () =>
      topology.getState().nodes.filter(isPart).find((node) => node.id === id);
    const node = part();
    if (!node || !config || store.getState().fixing) return;
    const key =
      lookOf(node.data).preset === "compute" ? "instances" : "capacity";
    setFixing(id);
    const size = await recorder.findSize(key, id, watch, {
      graph,
      load,
      outages,
    });
    setFixing(null);
    const name = part()?.data.label;
    if (size === undefined || !name) return;
    if (size === null) {
      setMessage({
        text: `A bigger ${name} alone doesn't fix this.`,
        changed: false,
        input: inputTextOf(topology),
      });
      return;
    }
    edit(`fix:${id}`, () =>
      topology.getState().updateNodeConfig(id, { [key]: size }),
    );
    const [old, next] = [config[key], size].map((n) => n.toLocaleString("en"));
    const each = config.instances > 1 ? " per copy" : "";
    setMessage({
      changed: true,
      input: inputTextOf(topology),
      text:
        key === "instances"
          ? `${name} now runs ${next} copies, was ${old}. That leaves some room.`
          : `${name} now handles ${next}/s${each}, was ${old}/s. That leaves some room.`,
    });
  };
}
