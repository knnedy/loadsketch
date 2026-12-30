"use client";

import { memo } from "react";
import {
  Handle,
  Position,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { Clock, PowerOff } from "lucide-react";
import { Tile } from "@/components/tile";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { CacheCaption, CopiesCaption, FixCaption, IdleCaption, LimitCaption, LossCaption, SlowCaption } from "@/features/run/components/captions";
import { LoadChart } from "@/features/run/components/load-chart";
import { useNow, useRun } from "@/features/run/run-provider";
import {
  estimateNodeLatency,
  formatLatency,
} from "@/lib/simulation/latency-display";
import type { TopologyNodeData } from "@/lib/topology/types";
import { cardOf, lookOf } from "@/lib/topology/kinds";
import { isUnused, readingOf } from "@/lib/simulation/recording";
import { isHurt } from "@/lib/simulation/damage";
import { glanceOf } from "@/lib/simulation/glance";
import { setupOf } from "@/lib/simulation/setup";
import { useDetail } from "../hooks/use-detail";

// A smaller size keeps a long word in one piece.
const longWord = (label: string) => Math.max(...label.split(/\s/).map((word) => word.length));

export const ComponentNode = memo(function ComponentNode({
  id,
  data,
  selected,
}: NodeProps<Node<TopologyNodeData, "component">>) {
  const frames = useRun((s) => s.run.frames);
  const { config, now } = useNow(id);
  const detail = useDetail();
  const { icon, kind, type, preset } = lookOf(data);
  // Another design is tested, so this one looks as it does while designing.
  const aside = useTopologyStore((s) => s.aside.has(id));
  const running = useTopologyStore((s) => s.running) && !aside;
  const part = useRun((s) => s.parts.get(id));
  const reading = config ? readingOf(config, now) : null;
  const health = reading?.health ?? "idle";
  const alert = health === "hot" || health === "warm";
  const p99 = now && !now.down && !isUnused(now) ? estimateNodeLatency(now)?.p99 : null;
  const moment = useRun((s) => (s.moment?.says.has(id) ? s.moment.kind : undefined));
  const step = useRun((s) => s.moment?.steps.get(id) ?? 0);
  const hot = health === "hot";
  const hurt = !hot && isHurt(now);
  const source = preset === "client";
  const tight = longWord(data.label) > (source ? 8 : 13);
  const copies = now?.copies ?? config?.instances ?? 1;
  const starting = now?.starting ?? 0;
  // The run's own numbers while there is one, and what it is set to otherwise.
  const plan = running ? config : part;
  const glance = plan && (!running || now) ? glanceOf(plan, now) : null;

  return (
    <div
      data-health={health}
      data-hurt={hurt || undefined}
      data-down={now?.down || undefined}
      data-aside={aside || undefined}
      title={aside ? "Test this design" : undefined}
      data-moment={moment}
      data-far={detail === "logo" || undefined}
      style={{ ...cardOf(preset), "--step": step } as React.CSSProperties}
      className={`node card flex flex-col rounded-xl border bg-card p-2.5 ${selected ? "is-selected" : ""}`}>
      {!source && <Handle id="in" type="target" position={Position.Left} />}
      {detail === "logo" ? (
        <div className="face grid h-full place-items-center">
          <Tile icon={icon} kind={kind} size={72} />
          <span className="sr-only">{data.label}</span>
        </div>
      ) : detail === "simple" ? (
        <div className="face flex h-full flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <Tile icon={icon} kind={kind} size={38} />
            {glance && (
              <div className="min-w-0 text-right whitespace-nowrap">
                <div className={`${hot ? "text-title leading-7 tracking-[-0.02em]" : "text-xl leading-5.5"} font-semibold ${alert ? "text-(--health-text)" : ""}`}>
                  {glance.value}
                </div>
                <div className={`text-sm ${hot ? "leading-3.5" : "leading-4"} ${source && hurt ? "fails font-medium text-(--hot)" : "text-muted-foreground"}`}>{glance.unit}</div>
              </div>
            )}
          </div>
          <div title={data.label} className={`-mb-1 line-clamp-2 pb-1 leading-5 font-semibold tracking-[-0.015em] break-words ${longWord(data.label) > (source ? 10 : 14) ? "text-base" : "text-xl"}`}>
            {data.label}
          </div>
        </div>
      ) : !running ? (
        <>
          {/* A word that doesn't fit gets the room of a smaller logo, not a break. */}
          <div className={`flex flex-1 items-center ${tight ? "gap-2" : "gap-2.5"}`}>
            <Tile icon={icon} kind={kind} size={tight ? 24 : 32} />
            <div className="min-w-0 flex-1">
              <div
                title={data.label}
                className={`line-clamp-2 leading-4 font-semibold break-words ${longWord(data.label) > (source ? 10 : 15) ? "text-tiny" : "text-name"}`}>
                {data.label}
              </div>
              <div className="truncate text-tiny leading-4 text-muted-foreground">
                {type}
              </div>
            </div>
          </div>
          <div className="truncate border-t pt-1.5 text-tiny leading-4 text-muted-foreground">
            {part && setupOf(part)}
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center gap-2.5">
            <Tile icon={icon} kind={kind} size={28} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-name leading-4 font-semibold">
                <span title={data.label} className="truncate">{data.label}</span>
                {(copies > 1 || starting > 0 || !!now?.lost) && (
                  <span
                    title={`${copies}${now?.lost ? ` of ${copies + now.lost}` : ""} ${copies === 1 && !now?.lost ? "copy" : "copies"}${now?.lost ? " up" : ""}${starting ? `, and ${starting} starting` : ""}`}
                    className="ml-auto rounded-sm bg-(--track) px-1 text-tiny leading-4 font-medium whitespace-nowrap">
                    ×{copies}
                    {starting > 0 && <span className="text-muted-foreground"> +{starting}</span>}
                  </span>
                )}
              </div>
              {/* The name says what it is, so the line is for the time. */}
              {p99 ? (
                <div
                  title={`The slowest 1% of answers take ${formatLatency(p99)} or more from here, with everything they wait for`}
                  className="flex items-center gap-1 text-tiny leading-4 text-muted-foreground">
                  <Clock aria-hidden className="size-3 shrink-0" />
                  <span className="shrink-0">{formatLatency(p99)}</span>
                  {/* The small traffic card has no room for it. */}
                  <span className={source ? "sr-only" : "truncate"}>slowest 1%</span>
                </div>
              ) : (
                <div className="truncate text-tiny leading-4 text-muted-foreground">{type}</div>
              )}
            </div>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span
              className={`flex items-center gap-1.5 truncate font-semibold ${hot ? "text-xl leading-5.5 tracking-[-0.015em]" : "text-sm leading-4.5"} ${alert ? "text-(--health-text)" : ""}`}>
              {now?.down && <PowerOff aria-hidden className="size-3.5" />}
              {reading?.value ?? "–"}
            </span>
            {/* What it loses is worth the whole line. */}
            {!hot && (
              <span className={`text-tiny whitespace-nowrap ${source && hurt ? "fails font-medium text-(--hot)" : "text-muted-foreground"}`}>
                {reading?.detail}
              </span>
            )}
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
      {running && config && (!now?.lost || starting > 0) && <CopiesCaption id={id} config={config} raised={selected} />}
      {running && !!now?.lost && <LossCaption id={id} raised={selected} />}
      {running && config && !!now?.slow && <SlowCaption id={id} config={config} raised={selected} />}
      {running && preset === "compute" && copies > 1 && <IdleCaption id={id} raised={selected} />}
      {running && preset === "cache" && config && <CacheCaption id={id} config={config} raised={selected} />}
      {running && <FixCaption id={id} raised={selected} />}
      {running && <LimitCaption id={id} raised={selected} />}
      <Handle id="out" type="source" position={Position.Right} />
    </div>
  );
});
