"use client";

import { useMemo } from "react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { groupNow, type GroupNow } from "@/lib/simulation/group";
import { useRun } from "./run-provider";

// What is happening in a group at the moment on screen, or null without a run.
export function useGroupNow(id: string): GroupNow | null {
  const frame = useRun((s) => s.run.frames[s.second - 1]);
  const configs = useRun((s) => s.configs);
  // A joined string is stable, so dragging doesn't redraw the group.
  const key = useTopologyStore((s) => {
    const inside = new Set(s.nodes.filter((n) => n.parentId === id).map((n) => n.id));
    const inbound = s.edges.filter((edge) => inside.has(edge.target) && !inside.has(edge.source));
    return JSON.stringify([[...inside], inbound.map((edge) => edge.id)]);
  });
  return useMemo(() => {
    if (!frame) return null;
    const [inside, inbound] = JSON.parse(key) as [string[], string[]];
    return groupNow(frame, inside.flatMap((node) => configs.get(node) ?? []), inbound);
  }, [frame, configs, key]);
}
