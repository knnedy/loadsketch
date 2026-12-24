"use client";

import { memo } from "react";
import { Icon } from "@iconify/react";
import {
  Handle,
  Position,
  useViewportStore,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { PowerOff } from "lucide-react";
import {
  estimateNodeLatency,
  formatLatency,
} from "@/lib/simulation/latency-display";
import type { TopologyNodeData } from "@/lib/topology/types";
import { cardOf, lookOf } from "../kinds";
import { readingOf } from "../recording";
import { useNow, useWorkspace } from "../use-workspace";
import { LoadChart } from "./chart";

// Below this zoom small text can't be read, so a card keeps only its logo,
// name and state, drawn larger.
const FAR = 0.45;

export function Tile({
  icon,
  kind,
  size = 34,
}: {
  icon: string;
  kind: string;
  size?: number;
}) {
  return (
    <span
      data-kind={kind}
      className="grid shrink-0 place-items-center rounded-[28%] bg-(--tint) text-(--tint-text)"
      style={{ width: size, height: size }}>
      <Icon icon={icon} width={size * 0.56} height={size * 0.56} />
    </span>
  );
}

export const PartNode = memo(function PartNode({
  id,
  data,
  selected,
}: NodeProps<Node<TopologyNodeData, "component">>) {
  const { run } = useWorkspace();
  const { config, now } = useNow(id);
  const far = useViewportStore((s) => s.transform[2] < FAR);
  const { icon, kind, type, preset } = lookOf(data);
  const reading = config ? readingOf(config, now) : null;
  const health = reading?.health ?? "idle";
  const alert = health === "hot" || health === "warm";
  const p99 = now && !now.down ? estimateNodeLatency(now)?.p99 : null;
  const source = preset === "client";

  return (
    <div
      data-health={health}
      data-down={now?.down || undefined}
      style={cardOf(preset)}
      className={`node card flex flex-col rounded-[14px] border bg-card p-3 ${selected ? "is-selected" : ""}`}>
      {!source && <Handle id="in" type="target" position={Position.Left} />}
      {far ? (
        <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
          <Tile icon={icon} kind={kind} size={52} />
          <span
            className={`w-full truncate text-xl leading-6 font-semibold ${alert ? "text-(--health-text)" : ""}`}>
            {alert ? reading?.value : data.label}
          </span>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2.5">
            <Tile icon={icon} kind={kind} />
            <div className="min-w-0 flex-1">
              <div title={data.label} className="truncate text-[15px] leading-5 font-semibold tracking-[-0.01em]">
                {data.label}
              </div>
              <div className="truncate text-[13px] leading-4 text-muted-foreground">
                {/* The small traffic card has room for one of the two. */}
                {[!(source && p99) && type, p99 && `p99 ${formatLatency(p99)}`]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
            {config && config.instances > 1 && (
              <span
                title={`${config.instances} copies`}
                className="self-start rounded-md bg-(--track) px-1.5 text-xs leading-5 font-medium">
                ×{config.instances}
              </span>
            )}
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span
              className={`flex items-center gap-1.5 truncate text-lg leading-5.5 font-semibold tracking-[-0.015em] ${alert ? "text-(--health-text)" : ""}`}>
              {now?.down && <PowerOff aria-hidden className="size-3.5" />}
              {reading?.value ?? "–"}
            </span>
            <span className="text-[13px] text-muted-foreground">
              {reading?.detail}
            </span>
          </div>
          {config && run.frames.length > 0 && (
            <LoadChart
              frames={run.frames}
              config={config}
              className="mt-2 min-h-0 flex-1"
            />
          )}
        </>
      )}
      <Handle id="out" type="source" position={Position.Right} />
    </div>
  );
});
