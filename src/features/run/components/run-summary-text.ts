import { formatRateCompact } from "@/lib/simulation/capacity";
import { formatLatency } from "@/lib/simulation/latency-display";
import type {
  BreakerSummary,
  LatencyHop,
  NodeSummary,
} from "@/lib/simulation/summary";

export function formatClock(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

export function formatPercent(share: number) {
  const rounded = Math.round(share * 1000) / 10;
  return `${share < 1 ? Math.min(rounded, 99.9) : rounded}%`;
}

function formatLag(seconds: number) {
  return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} s`;
}

export function rejectedDetail(node: NodeSummary) {
  const from =
    node.firstRefusedAt === null
      ? ""
      : ` from ${formatClock(node.firstRefusedAt)}`;
  const saturated =
    node.saturatedSeconds > 0
      ? ` · saturated ${formatClock(node.saturatedSeconds)}`
      : "";
  const retries =
    node.refusedRetries >= 1
      ? ` ${formatRateCompact(node.refusedRetries)} were retries.`
      : "";
  const timeouts =
    !node.isQueue && node.timedOut >= 1
      ? ` ${formatRateCompact(node.timedOut)} were queue timeouts.`
      : "";
  const limited =
    node.limited >= 1
      ? ` ${formatRateCompact(node.limited)} were rate limited.`
      : "";
  const down =
    node.unavailable >= 1
      ? ` ${formatRateCompact(node.unavailable)} were refused while down.`
      : "";
  return `Rejected ${formatRateCompact(node.refused)} requests${from}${saturated}.${retries}${timeouts}${limited}${down}`;
}

export function limiterDetail(node: NodeSummary) {
  const parts = [
    `limit ${formatRateCompact(node.rateLimit)}/s`,
    `${formatRateCompact(node.limited)} rejected`,
  ];
  if (node.firstLimitedAt !== null) {
    parts.push(`from ${formatClock(node.firstLimitedAt)}`);
  }
  return parts.join(" · ");
}

export function outageDetail(node: NodeSummary) {
  const parts = [`down ${formatClock(node.downSeconds)}`];
  if (node.firstDownAt !== null) {
    parts.push(`from ${formatClock(node.firstDownAt)}`);
  }
  parts.push(`${formatRateCompact(node.unavailable)} refused`);
  return parts.join(" · ");
}

export function queueDetail(node: NodeSummary) {
  const parts = [`peak depth ${formatRateCompact(node.peakQueue)}`];
  if (node.isQueue) parts.push(`peak lag ${formatLag(node.peakLagSeconds)}`);
  if (node.fullAt !== null) parts.push(`full at ${formatClock(node.fullAt)}`);
  if (node.timedOut >= 1) {
    parts.push(
      `${formatRateCompact(node.timedOut)} ${node.isQueue ? "expired (TTL)" : "timed out"}`,
    );
  }
  return parts.join(" · ");
}

export function breakerDetail(breaker: BreakerSummary) {
  const parts = [`${breaker.trips} ${breaker.trips === 1 ? "trip" : "trips"}`];
  if (breaker.firstOpenedAt !== null) {
    parts.push(`first open ${formatClock(breaker.firstOpenedAt)}`);
  }
  parts.push(`open ${formatClock(breaker.openSeconds)}`);
  if (breaker.halfOpenSeconds > 0) {
    parts.push(`half-open ${formatClock(breaker.halfOpenSeconds)}`);
  }
  parts.push(`${formatRateCompact(breaker.shortCircuited)} short-circuited`);
  return parts.join(" · ");
}

export function hopDetail(hop: LatencyHop, slowest: boolean) {
  const parts = [
    `${formatLatency(hop.ownMs)} here`,
    `${Math.round(hop.utilization * 100)}% utilized`,
  ];
  if (slowest) parts.push("slowest hop");
  return parts.join(" · ");
}
