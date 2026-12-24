import { toPercent, type SpecItem } from "@/components/field-parts";
import { formatRateCompact } from "@/lib/simulation/capacity";
import type { PRESETS, PresetKey } from "@/lib/simulation/presets";
import type { TopologyNodeData } from "@/lib/topology/types";

function formatDuration(ms: number) {
  if (ms >= 1000) return `${Math.round(ms / 100) / 10} s`;
  return `${Math.round(ms * 10) / 10} ms`;
}

function baseSpecs(
  key: PresetKey,
  data: TopologyNodeData,
  base: (typeof PRESETS)[PresetKey],
): SpecItem[] {
  const total = (data.capacity ?? base.capacity) * (data.instances ?? 1);
  const buffer = data.buffer ?? base.buffer;
  const latency = data.latencyMs ?? base.latencyMs;
  const timeout = data.timeoutMs ?? base.timeoutMs;
  const routing =
    (data.fanout ?? base.fanout) === "split" ? "weighted" : "fan-out";

  const capacity: SpecItem = {
    label: key === "queue" ? "Drain rate" : "Capacity",
    value: `${formatRateCompact(total)}/s`,
  };
  const latencyItem: SpecItem = {
    label: "Latency",
    value: formatDuration(latency),
  };
  const bufferItem: SpecItem = {
    label: key === "queue" ? "Max depth" : "Buffer",
    value: formatRateCompact(buffer),
    tone: buffer > 0 ? "default" : "muted",
  };
  const timeoutItem: SpecItem = {
    label: key === "queue" ? "TTL" : "Timeout",
    value: timeout > 0 ? formatDuration(timeout) : "off",
    tone: timeout > 0 ? "default" : "muted",
  };

  switch (key) {
    case "client":
      return [
        {
          label: "Rate",
          value: `${formatRateCompact(data.rps ?? base.rps)}/s`,
        },
        { label: "Routing", value: routing },
      ];
    case "cache":
      return [
        capacity,
        {
          label: "Hit ratio",
          value: `${toPercent(data.hitRatio ?? base.hitRatio)}%`,
        },
        latencyItem,
      ];
    case "loadBalancer":
      return [capacity, { label: "Routing", value: routing }, latencyItem];
    case "gateway":
    case "compute":
      return [capacity, latencyItem, bufferItem];
    case "database":
      return [capacity, bufferItem, timeoutItem];
    case "queue":
      return [capacity, bufferItem, timeoutItem];
    case "external":
      return [
        latencyItem,
        {
          label: "Error rate",
          value: `${toPercent(data.failRate ?? base.failRate)}%`,
        },
      ];
  }
}

// A rate limit shows up as an extra cell only once one is set.
export function specsFor(
  key: PresetKey,
  data: TopologyNodeData,
  base: (typeof PRESETS)[PresetKey],
): SpecItem[] {
  const items = baseSpecs(key, data, base);
  const limit = data.rateLimit ?? base.rateLimit;
  if (key !== "client" && limit > 0) {
    items.push({ label: "Limit", value: `${formatRateCompact(limit)}/s` });
  }
  return items;
}
