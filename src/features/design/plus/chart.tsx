"use client";

import { useId, useMemo } from "react";
import type { Frame, SimNode } from "@/lib/simulation/types";
import { SECONDS } from "../scene";
import { limitOf } from "./findings";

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

// One component over the whole run. The dashed line is its limit, and red is
// the part above it. A queue shows how much is waiting instead.
export function LoadChart({
  id,
  frames,
  config,
  second,
  className = "",
}: {
  id: string;
  frames: Frame[];
  config: SimNode;
  second: number;
  className?: string;
}) {
  const gradient = useId();
  const queue = config.role === "queue";
  const limit = queue ? config.buffer : limitOf(config);
  const { line, limitY } = useMemo(() => {
    const values = peaksOf(frames, (frame) => {
      const node = frame.nodes[id];
      return (queue ? node?.queue : node?.offered) ?? 0;
    });
    const peak = Math.max(1, ...values);
    // A limit far above the traffic would flatten the line, so it is left out.
    const shown = Number.isFinite(limit) && limit < peak * 4;
    const top = Math.max(peak, shown ? limit : 0) * HEADROOM;
    return {
      line: linePath(values, top),
      limitY: shown ? 100 - (limit / top) * 100 : null,
    };
  }, [frames, id, queue, limit]);
  const base = queue ? "var(--warm-fill)" : "var(--primary)";
  const left = `${((second - 1) / (SECONDS - 1)) * 100}%`;

  return (
    <div aria-hidden className={`relative ${className}`}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible">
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
        <path
          d={`${line}L100,100L0,100Z`}
          fill={`url(#${gradient})`}
          opacity=".18"
        />
        <path
          d={line}
          fill="none"
          stroke={`url(#${gradient})`}
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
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
      <span
        className="absolute inset-y-0 right-0 bg-card opacity-60"
        style={{ left }}
      />
      <span
        className="absolute -inset-y-0.5 w-px bg-foreground"
        style={{ left }}
      />
    </div>
  );
}
