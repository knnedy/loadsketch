"use client";

import { useMemo, useRef } from "react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import type { Target } from "@/lib/simulation/findings";
import { sizesToTry, type SizeKey } from "@/lib/simulation/recording";
import type { SimNode } from "@/lib/simulation/types";
import { reached, roomFor, type Roomier } from "@/lib/simulation/limits";
import { mostCopies, scales } from "@/lib/simulation/autoscale";
import { spread } from "@/lib/simulation/traffic";
import { addsCopies } from "@/lib/simulation/profiles";
import { isPart } from "@/lib/topology/kinds";
import { inputTextOf, useRecorder, useRun, useRunApi } from "./run-provider";

// Shows a place in the diagram, and the moment something happened there.
export function useGoTo() {
  const { goTo } = useDiagram();
  const run = useRunApi();
  return (target: Target, second?: number) => {
    if (second) run.getState().seek(second);
    goTo(target);
  };
}

// How much all clients send together, before the traffic changes.
export function useTraffic() {
  const { edit } = useDiagram();
  const topology = useTopologyStoreApi();
  const graph = useRun((s) => s.graph);
  const clients = useMemo(() => graph.nodes.filter(({ role }) => role === "source"), [graph]);
  const amounts = clients.map(({ rps }) => rps);
  const total = amounts.reduce((a, b) => a + b, 0);
  // Everyone's part from before a drag, so going through zero doesn't lose it.
  const parts = useRef(amounts);
  const drags = useRef(0);
  return {
    total,
    senders: clients.length,
    hold: () => {
      drags.current += 1;
      if (total > 0 || parts.current.length !== amounts.length) parts.current = amounts;
    },
    setTotal: (next: number, drag = false) => {
      const shares = spread(parts.current, next);
      const patches = new Map(clients.map(({ id }, i) => [id, { rps: shares[i] }]));
      edit(drag ? `traffic ${drags.current}` : "traffic", () => topology.getState().updateNodeConfigs(patches), drag);
    },
  };
}

// Gives whatever runs out first enough room for the next one to be the limit,
// and climbs again.
export function useMakeRoom() {
  const { edit } = useDiagram();
  const topology = useTopologyStoreApi();
  const store = useRunApi();
  return () => {
    const { climb, graph, pending, setMessage } = store.getState();
    if (!climb?.limits.length || pending) return;
    const parts = topology.getState().nodes.filter(isPart);
    const grown = reached(climb.limits).flatMap((limit) => {
      const node = parts.find(({ id }) => id === limit.id);
      if (!node) return [];
      const copies = addsCopies(node.data.componentId, node.data.category);
      const patch = roomFor(graph, climb.limits, limit, copies);
      const config = graph.nodes.find(({ id }) => id === limit.id)!;
      return [{ node, patch, ...roomText(node.data.label, config, patch) }];
    });
    edit("room", () => {
      topology.getState().updateNodeConfigs(new Map(grown.map(({ node, patch }) => [node.id, patch])));
    });
    setMessage({
      changed: true,
      input: inputTextOf(topology),
      text: grown.map(({ text }) => text).join(" "),
      says: new Map(grown.map(({ node, short }) => [node.id, short])),
    });
  };
}

function roomText(name: string, config: SimNode, patch: Roomier) {
  const [[key, size]] = Object.entries(patch) as [keyof Roomier, number][];
  const [old, now] = [key === "maxInstances" ? mostCopies(config) : config[key], size].map(
    (value) => value.toLocaleString("en"),
  );
  const does = {
    instances: `runs ${now} copies, was ${old}`,
    maxInstances: `grows to ${now} copies at most, was ${old}`,
    capacity: `handles ${now}/s, was ${old}/s`,
    atOnce: `takes ${now} at once, was ${old}`,
    rateLimit: `lets ${now}/s through, was ${old}/s`,
  }[key];
  return { text: `${name} now ${does}.`, short: wasNow(old, now, UNITS[key]) };
}

const UNITS = {
  capacity: "/s",
  rateLimit: "/s",
  atOnce: " at once",
  instances: " copies",
  maxInstances: " copies",
};

// What a fix changed, short enough to stand on a card.
const wasNow = (old: string, now: string, unit: string) =>
  `${old}${unit === "/s" ? unit : ""}, now ${now}${unit}`;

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
    const copies = addsCopies(node.data.componentId, node.data.category);
    const keys = sizesToTry(config, store.getState().run.frames, copies);
    setFixing(id);
    let key: SizeKey = keys[0];
    let size: number | null | undefined = null;
    for (key of keys) {
      size = await recorder.findSize(key, id, watch, { graph, load, outages });
      if (size !== null) break;
    }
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
      topology.getState().updateNodeConfig(id, {
        [key]: size,
        ...(key === "instances" && scales(config) && { maxInstances: Math.max(size, mostCopies(config)) }),
      }),
    );
    const [old, next] = [config[key], size].map((n) => n.toLocaleString("en"));
    const each = config.instances > 1 ? " per copy" : "";
    setMessage({
      changed: true,
      input: inputTextOf(topology),
      says: new Map([[id, wasNow(old, next, UNITS[key])]]),
      text: `${name} now ${
        key === "capacity"
          ? `handles ${next}/s${each}, was ${old}/s`
          : key === "atOnce"
            ? `takes ${next} at once${each}, was ${old}`
          : key === "maxInstances"
            ? `grows to ${next} copies at most, was ${old}`
            : scales(config)
              ? `starts with ${next} copies, was ${old}, so it doesn't have to wait for new ones`
              : `runs ${next} copies, was ${old}`
      }. That leaves some room.`,
    });
  };
}
