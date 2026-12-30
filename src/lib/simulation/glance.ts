import { mostCopies } from "./autoscale";
import { formatRateCompact } from "./capacity";
import { failingShare } from "./damage";
import { formatLatency } from "./latency-display";
import { healthOf, isUnused, limitOf, perSecond, type Health } from "./recording";
import type { NodeFrame, SimNode } from "./types";

// The one figure worth reading from far away, and a word for what it counts.
export interface Glance {
  health: Health;
  value: string;
  unit: string;
}

// Without a run it is what the component can take, with all its copies.
function limitAtMost(node: SimNode): Glance {
  if (node.role === "source") return { health: "idle", value: perSecond(node.rps), unit: "sent" };
  if (!Number.isFinite(limitOf(node))) {
    return { health: "idle", value: formatLatency(node.latencyMs), unit: "each" };
  }
  const full = node.capacity * Math.max(node.instances, mostCopies(node));
  const most = node.rateLimit > 0 ? Math.min(full, node.rateLimit) : full;
  return { health: "idle", value: perSecond(most), unit: "at most" };
}

export function glanceOf(node: SimNode, now?: NodeFrame): Glance {
  if (!now) return limitAtMost(node);
  const health = healthOf(now);
  const arriving = perSecond(now.offered);
  if (node.role === "source") return { health, value: arriving, unit: failingShare(now) || "sent" };
  if (now.down) return { health, value: "Down", unit: "" };
  const lost = now.dropped + now.timedOut;
  if (lost >= 0.5) return { health, value: perSecond(lost), unit: "lost" };
  if (now.queue >= 1) return { health, value: formatRateCompact(Math.round(now.queue)), unit: "waiting" };
  if (isUnused(now) || !Number.isFinite(limitOf(node))) return { health, value: arriving, unit: "arriving" };
  return { health, value: `${Math.round(Math.min(1, now.utilization) * 100)}%`, unit: "busy" };
}
