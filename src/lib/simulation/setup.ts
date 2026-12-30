import { mostCopies, scales } from "./autoscale";
import { formatSet } from "./capacity";
import { formatLatency } from "./latency-display";
import { limitOf } from "./recording";
import type { SimNode } from "./types";

const perSecond = (value: number) => `${formatSet(value)}/s`;

// How a component is set up, in a few words. It holds before any run.
export function setupOf(node: SimNode): string {
  if (node.role === "source") return `Sends ${perSecond(node.rps)}`;
  if (!Number.isFinite(limitOf(node))) {
    return `${formatLatency(node.latencyMs)} per request`;
  }
  const { instances, capacity, hitRatio } = node;
  const most = mostCopies(node);
  const rate = perSecond(capacity);
  return [
    scales(node) && most > instances
      ? `${instances} to ${most} × ${rate}`
      : instances > 1
        ? `${instances} × ${rate}`
        : `Up to ${rate}`,
    hitRatio > 0 && `${Math.round(hitRatio * 100)}% cached`,
  ]
    .filter(Boolean)
    .join(" · ");
}
