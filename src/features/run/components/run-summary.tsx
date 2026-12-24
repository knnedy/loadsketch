"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { formatLatency } from "@/lib/simulation/latency-display";
import { summarizeRun, type LatencyHop } from "@/lib/simulation/summary";
import type { TopologyNodeData } from "@/lib/topology/types";
import { cn } from "@/lib/utils";
import { useFocusNode } from "@/features/diagram/hooks/use-focus-node";
import { useSimulationStore } from "../store/simulation-provider";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { Group, NodeRow, Sparkline, Stat } from "./run-summary-parts";
import {
  breakerDetail,
  formatClock,
  formatPercent,
  hopDetail,
  limiterDetail,
  outageDetail,
  queueDetail,
  rejectedDetail,
} from "./run-summary-text";

const MAX_LISTED = 3;

// A thin, translucent scrollbar in the theme's muted colour. Chromium and
// Firefox use the standard properties; Safari gets the rounded thumb.
const SCROLLBAR = [
  "[scrollbar-width:thin]",
  "[scrollbar-color:color-mix(in_oklch,var(--muted-foreground)_35%,transparent)_transparent]",
  "[&::-webkit-scrollbar]:w-1.5",
  "[&::-webkit-scrollbar-track]:my-3",
  "[&::-webkit-scrollbar-track]:bg-transparent",
  "[&::-webkit-scrollbar-thumb]:rounded-full",
  "[&::-webkit-scrollbar-thumb]:bg-muted-foreground/30",
  "[&::-webkit-scrollbar-thumb:hover]:bg-muted-foreground/50",
];

function SummaryCard() {
  const [open, setOpen] = useState(true);
  const history = useSimulationStore((s) => s.history);
  const graph = useSimulationStore((s) => s.graph);
  const looped = useSimulationStore((s) => s.looped);
  const nodes = useTopologyStore((s) => s.nodes);
  const focusNode = useFocusNode();

  const summary = useMemo(
    () => (graph ? summarizeRun(history, graph) : null),
    [history, graph],
  );
  const labels = useMemo(() => {
    const map = new Map<string, string>();
    for (const node of nodes) {
      if (node.type === "component") {
        map.set(node.id, (node.data as TopologyNodeData).label);
      }
    }
    return map;
  }, [nodes]);

  if (!open || !summary) return null;

  const labelOf = (id: string) => labels.get(id) ?? id;
  const bottleneck = summary.bottleneck
    ? summary.nodes.find((node) => node.id === summary.bottleneck?.id)
    : undefined;
  const alsoRejecting = summary.nodes
    .filter((node) => node.refused >= 1 && node.id !== bottleneck?.id)
    .slice(0, MAX_LISTED);
  const queues = summary.nodes
    .filter((node) => node.peakQueue >= 1 || node.timedOut >= 1)
    .slice(0, MAX_LISTED);
  const limiters = summary.nodes
    .filter((node) => node.limited >= 1)
    .sort((a, b) => b.limited - a.limited || a.id.localeCompare(b.id))
    .slice(0, MAX_LISTED);
  const outages = summary.nodes
    .filter((node) => node.downSeconds > 0)
    .sort((a, b) => b.downSeconds - a.downSeconds || a.id.localeCompare(b.id))
    .slice(0, MAX_LISTED);
  const retryEdges = summary.retryEdges.slice(0, MAX_LISTED);
  const breakers = summary.breakers.slice(0, MAX_LISTED);
  const trips = summary.breakers.reduce((sum, b) => sum + b.trips, 0);
  const retryExtra =
    summary.generated > 0
      ? Math.round((summary.retried / summary.generated) * 100)
      : 0;
  const silentTimeouts = summary.nodes
    .filter((node) => node.isQueue)
    .reduce((sum, node) => sum + node.timedOut, 0);
  const failingTimeouts = Math.max(0, summary.timedOut - silentTimeouts);
  const latency = summary.latency;
  const slowestHop = latency?.path.reduce<LatencyHop | null>(
    (best, hop) => (!best || hop.ownMs > best.ownMs ? hop : best),
    null,
  );
  const allClear =
    !summary.bottleneck &&
    summary.successRate === 1 &&
    summary.lost < 1 &&
    summary.retried < 1 &&
    summary.timedOut < 1 &&
    summary.shortCircuited < 1 &&
    summary.throttled < 1 &&
    summary.unavailable < 1;

  return (
    <div
      className={cn(
        "absolute top-28 right-4 z-20 flex max-h-[calc(100%-8rem)] w-80 flex-col overflow-y-auto rounded-2xl border border-border bg-card/95 p-4 shadow-lg backdrop-blur-sm",
        SCROLLBAR,
      )}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Run summary</h3>
          <p className="text-xs text-muted-foreground">
            {formatClock(summary.seconds)} simulated
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close summary"
          className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground">
          <X size={14} />
        </button>
      </div>

      <div className="mt-3">
        <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
          Success rate
        </p>
        <p className="font-mono text-2xl font-semibold text-foreground">
          {formatPercent(summary.successRate)}
        </p>
        <p className="text-xs text-muted-foreground">
          {formatRateCompact(summary.succeeded)} of{" "}
          {formatRateCompact(summary.generated)} requests completed
        </p>
      </div>

      <div className="mt-3">
        <Sparkline history={history} />
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>0:00</span>
          <span className="flex items-center gap-2">
            <span className="flex items-center gap-1">
              <span className="h-0.5 w-3 rounded bg-primary" />
              goodput
            </span>
            <span className="flex items-center gap-1">
              <span className="h-0.5 w-3 rounded bg-muted-foreground/70" />
              generated
            </span>
          </span>
          <span>{formatClock(summary.seconds)}</span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat label="Generated" value={formatRateCompact(summary.generated)} />
        <Stat
          label="Dropped"
          value={formatRateCompact(summary.dropped)}
          className={summary.dropped >= 1 ? "text-destructive" : undefined}
        />
        <Stat
          label="Timed out"
          value={formatRateCompact(summary.timedOut)}
          className={
            summary.timedOut >= 1
              ? "text-amber-600 dark:text-amber-400"
              : undefined
          }
        />
        <Stat
          label="Lost (async)"
          value={formatRateCompact(summary.lost)}
          className={
            summary.lost >= 1 ? "text-amber-600 dark:text-amber-400" : undefined
          }
        />
        {summary.shortCircuited >= 1 && (
          <Stat
            label="Short-circuited"
            value={formatRateCompact(summary.shortCircuited)}
            className="text-amber-600 dark:text-amber-400"
          />
        )}
        {summary.throttled >= 1 && (
          <Stat
            label="Rate limited"
            value={formatRateCompact(summary.throttled)}
            className="text-amber-600 dark:text-amber-400"
          />
        )}
        {summary.unavailable >= 1 && (
          <Stat
            label="Refused (down)"
            value={formatRateCompact(summary.unavailable)}
            className="text-destructive"
          />
        )}
      </div>

      {latency && (
        <div className="mt-4">
          <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
            End-to-end latency (est.)
          </p>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            <Stat label="p50" value={`≈${formatLatency(latency.p50)}`} />
            <Stat label="p95" value={`≈${formatLatency(latency.p95)}`} />
            <Stat label="p99" value={`≈${formatLatency(latency.p99)}`} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Peak p99 ≈{formatLatency(latency.peak.p99)} at{" "}
            {formatClock(latency.peak.at)}.
          </p>
        </div>
      )}

      {summary.firstFailureAt !== null && (
        <p className="mt-3 text-xs text-muted-foreground">
          Failure onset: more than 2% of requests failing from{" "}
          {formatClock(summary.firstFailureAt)}.
        </p>
      )}
      {summary.retried >= 1 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Retries added {formatRateCompact(summary.retried)} requests
          {summary.generated > 0 ? ` (+${retryExtra}% over generated)` : ""}.
          Dropped includes retry attempts.
        </p>
      )}
      {summary.timedOut >= 1 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Timeouts expired {formatRateCompact(summary.timedOut)} requests:{" "}
          {formatRateCompact(failingTimeouts)} failed their callers,{" "}
          {formatRateCompact(silentTimeouts)} were silent queue TTL expiries.
        </p>
      )}
      {summary.shortCircuited >= 1 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Circuit breakers short-circuited{" "}
          {formatRateCompact(summary.shortCircuited)} requests ({trips}{" "}
          {trips === 1 ? "trip" : "trips"}). They failed their callers but never
          loaded the target.
        </p>
      )}
      {summary.throttled >= 1 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Rate limiters rejected {formatRateCompact(summary.throttled)} requests
          (429-style) before they used any capacity. Dropped and Lost (async)
          include them.
        </p>
      )}
      {summary.unavailable >= 1 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Killed nodes refused {formatRateCompact(summary.unavailable)} requests
          (connection refused) while down. Dropped and Lost (async) include
          them.
        </p>
      )}
      {allClear && (
        <p className="mt-3 text-xs text-muted-foreground">
          All requests completed. Nothing was dropped, timed out, rate limited,
          short-circuited, refused or lost.
        </p>
      )}

      {bottleneck && summary.bottleneck && (
        <Group
          title={
            summary.bottleneck.kind === "refusing"
              ? "Bottleneck"
              : "Highest utilization"
          }>
          <NodeRow
            label={labelOf(bottleneck.id)}
            detail={
              summary.bottleneck.kind === "refusing"
                ? rejectedDetail(bottleneck)
                : `Peak utilization ${Math.round(bottleneck.peakUtilization * 100)}%. No requests rejected.`
            }
            onSelect={() => focusNode(bottleneck.id)}
          />
        </Group>
      )}

      {alsoRejecting.length > 0 && (
        <Group title="Also rejecting">
          {alsoRejecting.map((node) => (
            <NodeRow
              key={node.id}
              label={labelOf(node.id)}
              detail={rejectedDetail(node)}
              onSelect={() => focusNode(node.id)}
            />
          ))}
        </Group>
      )}

      {latency && latency.path.length > 0 && (
        <Group title="Critical path at peak p99">
          {latency.path.map((hop) => (
            <NodeRow
              key={hop.id}
              label={labelOf(hop.id)}
              detail={hopDetail(hop, hop === slowestHop)}
              onSelect={() => focusNode(hop.id)}
            />
          ))}
        </Group>
      )}

      {outages.length > 0 && (
        <Group title="Outages">
          {outages.map((node) => (
            <NodeRow
              key={node.id}
              label={labelOf(node.id)}
              detail={outageDetail(node)}
              onSelect={() => focusNode(node.id)}
            />
          ))}
        </Group>
      )}

      {limiters.length > 0 && (
        <Group title="Rate limiters">
          {limiters.map((node) => (
            <NodeRow
              key={node.id}
              label={labelOf(node.id)}
              detail={limiterDetail(node)}
              onSelect={() => focusNode(node.id)}
            />
          ))}
        </Group>
      )}

      {breakers.length > 0 && (
        <Group title="Circuit breakers">
          {breakers.map((breaker) => (
            <NodeRow
              key={breaker.id}
              label={`${labelOf(breaker.source)} → ${labelOf(breaker.target)}`}
              detail={breakerDetail(breaker)}
              onSelect={() => focusNode(breaker.target)}
            />
          ))}
        </Group>
      )}

      {retryEdges.length > 0 && (
        <Group title="Top retry edges">
          {retryEdges.map((edge) => (
            <NodeRow
              key={edge.id}
              label={`${labelOf(edge.source)} → ${labelOf(edge.target)}`}
              detail={`${formatRateCompact(edge.retried)} retries · peak ${formatRateCompact(edge.peakRate)}/s`}
              onSelect={() => focusNode(edge.target)}
            />
          ))}
        </Group>
      )}

      {queues.length > 0 && (
        <Group title="Queues and buffers">
          {queues.map((node) => (
            <NodeRow
              key={node.id}
              label={labelOf(node.id)}
              detail={queueDetail(node)}
              onSelect={() => focusNode(node.id)}
            />
          ))}
        </Group>
      )}

      <p className="mt-4 text-[11px] text-muted-foreground">
        Illustrative only. Capacities are assumptions: read this as the shape of
        a failure, not a forecast. Latency percentiles are estimates that assume
        each component works on capacity × latency requests at once, exponential
        service times and independent nodes. Load adds waiting only where there
        is a buffer.
        {looped &&
          " Work that goes round a loop arrives one 0.1 s step later."}
      </p>
    </div>
  );
}

export function RunSummary() {
  const finished = useSimulationStore((s) => s.status === "finished");
  return finished ? <SummaryCard /> : null;
}
