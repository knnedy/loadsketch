"use client";

import { useMemo, useState } from "react";
import type { Frame } from "@/lib/simulation/types";
import { clock, healthOf } from "../scene";

const COLUMNS = 100;

// Each column is a slice of the run: how much was sent, and how much of it
// was lost. Drag anywhere to move through time.
export function Timeline({
  frames,
  second,
  onSeek,
}: {
  frames: Frame[];
  second: number;
  onSeek: (second: number) => void;
}) {
  const columns = useMemo(() => {
    const span = frames.length / COLUMNS;
    const peak = Math.max(1, ...frames.map((f) => f.totals.generated));
    return Array.from({ length: COLUMNS }, (_, i) => {
      const slice = frames.slice(Math.floor(i * span), Math.floor((i + 1) * span));
      const mean = (pick: (frame: Frame) => number) =>
        slice.reduce((sum, frame) => sum + pick(frame), 0) / slice.length;
      const sent = mean((f) => f.totals.generated);
      const lost = mean((f) => f.totals.dropped + f.totals.lost);
      const health = slice.flatMap((f) => Object.values(f.nodes).map(healthOf));
      return {
        height: (sent / peak) * 100,
        // Small losses still get a visible sliver.
        lost: lost > 0 ? Math.max(12, (lost / Math.max(1, sent)) * 100) : 0,
        warm: health.includes("warm"),
      };
    });
  }, [frames]);
  const [hover, setHover] = useState<number | null>(null);
  const position = (second / frames.length) * 100;

  return (
    <div
      className="relative h-12 min-w-0 flex-1"
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        const share = (event.clientX - box.left) / box.width;
        setHover(Math.min(1, Math.max(0, share)));
      }}
      onPointerLeave={() => setHover(null)}>
      <div aria-hidden className="absolute inset-0 flex items-end gap-0 sm:gap-0.5">
        {columns.map((column, i) => (
          <span
            key={i}
            className="flex min-w-0 flex-1 flex-col gap-px max-sm:*:rounded-none"
            style={{
              height: `${column.height}%`,
              opacity: (i / COLUMNS) * 100 < position ? 1 : 0.38,
            }}>
            {column.lost > 0 && (
              <span
                className="rounded-full bg-[var(--hot)]"
                style={{ height: `${column.lost}%` }}
              />
            )}
            <span
              className="min-h-0 flex-1 rounded-full"
              style={{
                background: column.warm
                  ? "var(--warm-fill)"
                  : "color-mix(in oklch, var(--foreground) 62%, transparent)",
              }}
            />
          </span>
        ))}
      </div>
      <span
        aria-hidden
        className="pointer-events-none absolute -inset-y-1.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
        style={{ left: `${position}%` }}
      />
      {hover !== null && (
        <span
          aria-hidden
          className="floating pointer-events-none absolute bottom-full mb-4 -translate-x-1/2 rounded-lg px-2 py-1 text-xs font-medium"
          style={{ left: `${hover * 100}%` }}>
          {clock(hover * frames.length)}
        </span>
      )}
      <input
        type="range"
        aria-label="Time in the run"
        aria-valuetext={clock(second)}
        min={1}
        max={frames.length}
        value={second}
        onChange={(event) => onSeek(Number(event.target.value))}
        className="absolute inset-0 size-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
