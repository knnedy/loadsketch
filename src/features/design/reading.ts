import type { PresetKey } from "@/lib/simulation/presets";
import type { Frame, SimNode } from "@/lib/simulation/types";
import type { MachineKind, Reading } from "./machines";
import { healthOf, sceneEdges, slotsOf } from "./scene";

export const machineOf: Record<PresetKey, MachineKind> = {
  client: "traffic",
  cache: "cache",
  loadBalancer: "balancer",
  gateway: "balancer",
  compute: "workers",
  database: "workers",
  queue: "queue",
  external: "external",
};

export function readingOf(config: SimNode, frames: Frame[]): Reading {
  const now = frames.at(-1)?.nodes[config.id];
  return {
    load: now?.utilization ?? 0,
    offered: now?.offered ?? 0,
    losing: healthOf(now) === "hot",
    waiting: now?.queue ?? 0,
    buffer: config.buffer,
    slots: slotsOf(config),
    hitRatio: config.hitRatio,
    lanes: sceneEdges.filter((edge) => edge.source === config.id).length,
    history: frames.map((frame) => frame.nodes[config.id]?.offered ?? 0),
  };
}
