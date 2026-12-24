"use client";

import { useMemo } from "react";
import type { Frame } from "@/lib/simulation/types";
import { clock, healthLine, healthOf, type Health } from "../scene";

const WIDTH = 1000;
const HEIGHT = 72;
const SEVERITY: Health[] = ["idle", "flowing", "strained", "failing"];

// The worst component health in each second, joined into stretches.
function stretches(frames: Frame[]) {
  const result: { health: Health; start: number; length: number }[] = [];
  frames.forEach((frame, start) => {
    const worst = Math.max(
      ...Object.values(frame.nodes).map((node) =>
        SEVERITY.indexOf(healthOf(node)),
      ),
    );
    const last = result.at(-1);
    if (last && last.health === SEVERITY[worst]) last.length += 1;
    else result.push({ health: SEVERITY[worst], start, length: 1 });
  });
  return result;
}

// Requests sent against requests answered. The gap between them is the loss.
export function RunTimeline({
  frames,
  second,
  onSeek,
  brokeAt,
}: {
  frames: Frame[];
  second: number;
  onSeek: (second: number) => void;
  brokeAt: number | null;
}) {
  const { sent, answered, gap } = useMemo(() => {
    const peak = Math.max(1, ...frames.map((f) => f.totals.generated)) * 1.08;
    const x = (i: number) => ((i / (frames.length - 1)) * WIDTH).toFixed(1);
    const y = (value: number) => (HEIGHT - (value / peak) * HEIGHT).toFixed(1);
    const top = frames.map((f, i) => `${x(i)} ${y(f.totals.generated)}`);
    const low = frames.map((f, i) => `${x(i)} ${y(f.totals.goodput)}`);
    return {
      sent: `M${top.join("L")}`,
      answered: `M0 ${HEIGHT}L${low.join("L")}L${WIDTH} ${HEIGHT}Z`,
      gap: `M${top.join("L")}L${low.toReversed().join("L")}Z`,
    };
  }, [frames]);
  const bands = useMemo(() => stretches(frames), [frames]);
  const last = frames.length;
  const at = (value: number) => `${(value / last) * 100}%`;

  return (
    <div className="relative min-w-0 flex-1 self-stretch pt-7 pb-8">
      <div className="relative h-full">
        <svg
          aria-hidden
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full">
          <path d={answered} fill="var(--water)" opacity={0.22} />
          <path d={gap} fill="var(--fault)" opacity={0.75} />
          <path
            d={sent}
            fill="none"
            stroke="var(--foreground)"
            strokeWidth={1.25}
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={`M0 ${HEIGHT}H${WIDTH}`}
            stroke="var(--input)"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {brokeAt !== null && (
          <button
            type="button"
            onClick={() => onSeek(brokeAt)}
            className="press absolute bottom-full z-20 mb-1 -translate-x-1/2 rounded px-1.5 text-[11px] leading-4 font-semibold whitespace-nowrap hover:bg-secondary"
            style={{ left: at(brokeAt), color: "var(--fault)" }}>
            Breaks at {clock(brokeAt)}
          </button>
        )}
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-y-1 z-10 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
          style={{ left: at(second) }}>
          <span className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rounded-[3px] bg-foreground" />
        </div>
        <div aria-hidden className="absolute inset-x-0 -bottom-1.5 h-1.5">
          {bands.map((band) => (
            <span
              key={band.start}
              className="absolute inset-y-0 border-r border-card"
              style={{
                left: at(band.start),
                width: at(band.length),
                background: healthLine[band.health],
              }}
            />
          ))}
        </div>
        <input
          type="range"
          aria-label="Time in the run"
          aria-valuetext={clock(second)}
          min={1}
          max={last}
          value={second}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="absolute inset-0 size-full cursor-ew-resize opacity-0"
        />
        <div
          aria-hidden
          className="absolute inset-x-0 top-full mt-3 flex justify-between text-[11px] leading-3 text-muted-foreground">
          {[0, 1, 2, 3, 4, 5].map((part) => (
            <span key={part}>{clock((last / 5) * part)}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
