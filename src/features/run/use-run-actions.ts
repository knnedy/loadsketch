"use client";

import { useMemo, useRef } from "react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import type { NodeConfigPatch } from "@/features/diagram/store/types";
import type { Target } from "@/lib/simulation/findings";
import { sendersIn } from "@/lib/simulation/graph";
import type { SimGraph, SimNode } from "@/lib/simulation/types";
import { alongWith, reached, roomFor, type Limit, type Roomier } from "@/lib/simulation/limits";
import { mostCopies } from "@/lib/simulation/autoscale";
import { spread } from "@/lib/simulation/traffic";
import { addsCopies } from "@/lib/simulation/profiles";
import { isPart } from "@/lib/topology/kinds";
import type { TopologyNodeData } from "@/lib/topology/types";
import { inputTextOf, useRun, useRunApi } from "./run-provider";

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
  const clients = useMemo(() => sendersIn(graph), [graph]);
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
    const grown = growthOf(graph, climb.limits, parts);
    edit("room", () => {
      topology.getState().updateNodeConfigs(new Map(grown.map(({ id, patch }) => [id, patch])));
    });
    setMessage({
      changed: true,
      input: inputTextOf(topology),
      text: grown.map(({ text }) => text).join(" "),
      says: new Map(grown.map(({ id, short }) => [id, short])),
    });
  };
}

type Placed = { id: string; data: TopologyNodeData };

export interface Growth {
  id: string;
  patch: NodeConfigPatch;
  text: string;
  short: string;
}

// What gives room to everything that runs out first, except where there is a choice.
export function growthOf(graph: SimGraph, limits: Limit[], parts: Placed[], except?: string): Growth[] {
  return reached(limits).flatMap((limit) => {
    const node = parts.find(({ id }) => id === limit.id);
    if (!node || node.id === except) return [];
    const copies = addsCopies(node.data.componentId, node.data.category);
    const patch = roomFor(graph, limits, limit, copies);
    const config = graph.nodes.find(({ id }) => id === limit.id)!;
    return [
      { id: node.id, patch, ...roomText(node.data.label, config, patch) },
      ...partitionsFor(graph, limit.id, patch, nameIn(parts)),
    ].filter(({ text }) => text);
  });
}

type Named = { id: string; data: { label: string } };
export const nameIn = (parts: Named[]) => (id: string) => parts.find((part) => part.id === id)?.data.label ?? id;

// Copies beyond the partitions of their queue do nothing, so those grow along.
export function partitionsFor(graph: SimGraph, id: string, patch: Roomier, nameOf: (id: string) => string) {
  return alongWith(graph, id, patch).map(({ queue, partitions }) => ({
    id: queue.id,
    patch: { partitions },
    text: `${nameOf(queue.id)} now has ${partitions.toLocaleString("en")} partitions, was ${queue.partitions.toLocaleString("en")}, so each copy of ${nameOf(id)} gets work.`,
    short: wasNow(String(queue.partitions), String(partitions), " partitions"),
  }));
}

export function roomText(name: string, config: SimNode, patch: Roomier) {
  const [[key, size]] = Object.entries(patch) as [keyof Roomier, number][];
  // It already has the copies, and only its queue has to change.
  if (size === config[key]) return { text: "", short: "" };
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

export const UNITS = {
  capacity: "/s",
  rateLimit: "/s",
  atOnce: " at once",
  instances: " copies",
  maxInstances: " copies",
};

// What a fix changed, short enough to stand on a card.
export const wasNow = (old: string, now: string, unit: string) =>
  `${old}${unit === "/s" ? unit : ""}, now ${now}${unit}`;
