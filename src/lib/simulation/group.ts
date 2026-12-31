import { healthOf } from "./recording";
import type { Frame, SimNode } from "./types";

export interface GroupNow {
  // What crosses into the group, and what traffic inside it sends.
  inflow: number;
  sent: number;
  worst: "hot" | "warm" | null;
  // That one was taken down, which needn't lose anything.
  down: boolean;
  // The component in most trouble, or else the one closest to its limit.
  busiest: string | null;
}

const RANK = { hot: 3, warm: 2, fine: 1, idle: 0 };

// A group at one moment. `inbound` are the links that cross into it.
export function groupNow(frame: Frame, inside: SimNode[], inbound: string[]): GroupNow {
  const sources = inside.filter((node) => node.role === "source");
  const states = inside
    .filter((node) => node.role !== "source")
    .map(({ id }) => {
      const now = frame.nodes[id];
      return {
        id,
        health: healthOf(now),
        lost: now ? now.dropped + now.timedOut : 0,
        down: now?.down ?? false,
        busy: now?.utilization ?? 0,
      };
    })
    .sort(
      (a, b) =>
        RANK[b.health] - RANK[a.health] ||
        Number(b.down) - Number(a.down) ||
        b.lost - a.lost ||
        b.busy - a.busy,
    );
  const [first] = states;
  return {
    inflow: inbound.reduce((sum, id) => sum + (frame.edges[id]?.flow ?? 0), 0),
    sent: sources.reduce((sum, { id }) => sum + (frame.nodes[id]?.offered ?? 0), 0),
    worst: first?.health === "hot" || first?.health === "warm" ? first.health : null,
    down: first?.down ?? false,
    busiest: first && first.health !== "idle" ? first.id : null,
  };
}
