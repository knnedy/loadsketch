"use client";

import { memo } from "react";
import {
  Handle,
  Position,
  useViewportStore,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { PowerOff } from "lucide-react";
import { Tile } from "@/components/tile";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { CopiesCaption, LimitCaption } from "@/features/run/components/captions";
import { LoadChart } from "@/features/run/components/load-chart";
import { useNow, useRun } from "@/features/run/run-provider";
import {
  estimateNodeLatency,
  formatLatency,
} from "@/lib/simulation/latency-display";
import type { TopologyNodeData } from "@/lib/topology/types";
import { cardOf, lookOf } from "@/lib/topology/kinds";
import { readingOf } from "@/lib/simulation/recording";
import { setupOf } from "@/lib/simulation/setup";

// Below this zoom small text can't be read, so a card keeps only its logo,
// name and state, drawn larger.
const FAR = 0.45;

export const ComponentNode = memo(function ComponentNode({
  id,
  data,
  selected,
}: NodeProps<Node<TopologyNodeData, "component">>) {
  const frames = useRun((s) => s.run.frames);
  const { config, now } = useNow(id);
  const drawAll = useTopologyStore((s) => s.drawAll);
  const zoomedOut = useViewportStore((s) => s.transform[2] < FAR);
  const far = drawAll ? drawAll === "simple" : zoomedOut;
  const { icon, kind, type, preset } = lookOf(data);
  const running = useTopologyStore((s) => s.running);
  const part = useRun((s) => s.parts.get(id));
  const reading = config ? readingOf(config, now) : null;
  const health = reading?.health ?? "idle";
  const alert = health === "hot" || health === "warm";
  const p99 = now && !now.down ? estimateNodeLatency(now)?.p99 : null;
  const source = preset === "client";
  const copies = now?.copies ?? config?.instances ?? 1;
  const starting = now?.starting ?? 0;

  return (
    <div
      data-health={health}
      data-down={now?.down || undefined}
      style={cardOf(preset)}
      className={`node card flex flex-col rounded-xl border bg-card p-2.5 ${selected ? "is-selected" : ""}`}>
      {!source && <Handle id="in" type="target" position={Position.Left} />}
      {far ? (
        <div className="flex h-full flex-col items-center justify-center gap-1.5 text-center">
          <Tile icon={icon} kind={kind} size={44} />
          <span
            className={`w-full truncate text-lg leading-5.5 font-semibold ${alert ? "text-(--health-text)" : ""}`}>
            {alert ? reading?.value : data.label}
          </span>
        </div>
      ) : !running ? (
        <>
          <div className="flex flex-1 items-center gap-2.5">
            <Tile icon={icon} kind={kind} />
            <div className="min-w-0 flex-1">
              <div
                title={data.label}
                className="line-clamp-2 text-[13px] leading-4 font-semibold break-words">
                {data.label}
              </div>
              <div className="truncate text-[11px] leading-4 text-muted-foreground">
                {type}
              </div>
            </div>
          </div>
          <div className="truncate border-t pt-1.5 text-[11px] leading-4 text-muted-foreground">
            {part && setupOf(part)}
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center gap-2.5">
            <Tile icon={icon} kind={kind} size={28} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[13px] leading-4 font-semibold">
                <span title={data.label} className="truncate">{data.label}</span>
                {(copies > 1 || starting > 0) && (
                  <span
                    title={`${copies} ${copies === 1 ? "copy" : "copies"}${starting ? `, and ${starting} starting` : ""}`}
                    className="ml-auto rounded bg-(--track) px-1 text-[11px] leading-4 font-medium whitespace-nowrap">
                    ×{copies}
                    {starting > 0 && <span className="text-muted-foreground"> +{starting}</span>}
                  </span>
                )}
              </div>
              <div className="truncate text-[11px] leading-4 text-muted-foreground">
                {/* The small traffic card has room for one of the two. */}
                {[!(source && p99) && type, p99 && `p99 ${formatLatency(p99)}`]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span
              className={`flex items-center gap-1.5 truncate text-sm leading-4.5 font-semibold ${alert ? "text-(--health-text)" : ""}`}>
              {now?.down && <PowerOff aria-hidden className="size-3.5" />}
              {reading?.value ?? "–"}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {reading?.detail}
            </span>
          </div>
          {config && frames.length > 0 && (
            <LoadChart
              frames={frames}
              config={config}
              className="mt-1 min-h-0 flex-1"
            />
          )}
        </>
      )}
      {running && config && <CopiesCaption id={id} config={config} raised={selected} />}
      {running && <LimitCaption id={id} raised={selected} />}
      <Handle id="out" type="source" position={Position.Right} />
    </div>
  );
});
