"use client";

import { memo, useId, useMemo } from "react";
import { scales } from "@/lib/simulation/autoscale";
import type { Frame, SimNode } from "@/lib/simulation/types";
import { limitOf } from "@/lib/simulation/recording";

const POINTS = 100;
const HEADROOM = 1.12;

// The highest value in each slice, so a short peak is never smoothed away.
export function peaksOf(frames: Frame[], pick: (frame: Frame) => number) {
  const span = frames.length / POINTS;
  return Array.from({ length: POINTS }, (_, i) =>
    Math.max(
      ...frames.slice(Math.floor(i * span), Math.floor((i + 1) * span)).map(pick),
    ),
  );
}

// Steps, because each value holds for its whole slice of time.
export function linePath(values: number[], top: number) {
  const y = (value: number) => (100 - (value / top) * 100).toFixed(2);
  return values
    .map((value, i) => `${i ? "L" : "M"}${i},${y(value)}L${i + 1},${y(value)}`)
    .join("");
}

// A limit far above the traffic would flatten the line, so it is left out.
const near = (limit: number, peak: number) => Number.isFinite(limit) && limit < peak * 4;

// Whether the chart below draws the limit, so the words beside it agree.
export function showsLimit(frames: Frame[], config: SimNode) {
  const nodes = frames.map((frame) => frame.nodes[config.id]);
  const peak = Math.max(1, ...nodes.map((node) => node?.offered ?? 0));
  return scales(config) || nodes.some((node) => near(limitOf(config, node), peak));
}

// One component over the whole run. The dashed line is its limit, and red is
// the part above it. A queue shows how much is waiting instead.
export const LoadChart = memo(function LoadChart({
  frames,
  config,
  className = "",
}: {
  frames: Frame[];
  config: SimNode;
  className?: string;
}) {
  const gradient = useId();
  const { id } = config;
  const queue = config.role === "queue";
  const limit = queue ? config.buffer : limitOf(config);
  // Copies that come and go, or that share only the reading, make it move.
  const grows =
    scales(config) ||
    (!queue && frames.some(({ nodes }) => nodes[id]?.lost || nodes[id]?.limit !== undefined));
  const { line, limitY, limits } = useMemo(() => {
    const values = peaksOf(frames, (frame) => {
      const node = frame.nodes[id];
      return (queue ? node?.queue : node?.offered) ?? 0;
    });
    const peak = Math.max(1, ...values);
    if (grows) {
      // The limit climbs as copies join, so it is a line of its own.
      const most = peaksOf(frames, (frame) => limitOf(config, frame.nodes[id]));
      const top = Math.max(peak, ...(scales(config) ? most : most.filter((value) => near(value, peak)))) * HEADROOM;
      // What is far above stays just out of sight.
      const seen = most.map((value) => Math.min(value, top * 2));
      return { line: linePath(values, top), limitY: null, limits: linePath(seen, top) };
    }
    const shown = near(limit, peak);
    const top = Math.max(peak, shown ? limit : 0) * HEADROOM;
    return {
      line: linePath(values, top),
      limitY: shown ? 100 - (limit / top) * 100 : null,
      limits: null,
    };
  }, [frames, id, queue, limit, grows, config]);
  const base = queue ? "var(--warm-fill)" : "var(--answered)";
  const paint = `url(#${gradient})`;

  return (
    <div aria-hidden className={`relative ${className}`}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className={`absolute inset-0 size-full ${limits ? "overflow-hidden" : "overflow-visible"}`}>
        <linearGradient
          id={gradient}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2="0"
          y2="100">
          <stop offset={`${limitY ?? 0}%`} stopColor="var(--hot-fill)" />
          <stop offset={`${limitY ?? 0}%`} stopColor={base} />
        </linearGradient>
        {limits && (
          <clipPath id={`${gradient}-over`}>
            <path d={`${limits}L100,-10L0,-10Z`} />
          </clipPath>
        )}
        <path d={`${line}L100,100L0,100Z`} fill={paint} opacity=".18" />
        <path
          d={line}
          fill="none"
          stroke={paint}
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
        {limits && (
          <>
            <g clipPath={`url(#${gradient}-over)`}>
              <path d={`${line}L100,100L0,100Z`} fill="var(--hot-fill)" opacity=".3" />
              <path d={line} fill="none" stroke="var(--hot-fill)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            </g>
            <path d={limits} fill="none" stroke="var(--muted-foreground)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          </>
        )}
        {limitY !== null && (
          <line
            x1="0"
            x2="100"
            y1={limitY}
            y2={limitY}
            stroke="var(--muted-foreground)"
            strokeWidth="1"
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      {/* What has not happened yet is dimmed. */}
      <span className="absolute inset-y-0 right-0 left-(--now) bg-(--surface,var(--card)) opacity-60" />
      <span className="absolute -inset-y-0.5 left-(--now) w-px bg-foreground" />
    </div>
  );
});
