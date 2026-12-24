import type { ReactNode } from "react";
import type { Frame } from "@/lib/simulation/types";
import { cn } from "@/lib/utils";

const CHART_WIDTH = 288;
const CHART_HEIGHT = 56;
const CHART_PADDING = 2;

function linePath(
  history: Frame[],
  pick: (frame: Frame) => number,
  max: number,
) {
  const last = Math.max(1, history.length - 1);
  const usable = CHART_HEIGHT - CHART_PADDING * 2;
  return history
    .map((frame, index) => {
      const x = (index / last) * CHART_WIDTH;
      const y = CHART_HEIGHT - CHART_PADDING - (pick(frame) / max) * usable;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join("");
}

export function Sparkline({ history }: { history: Frame[] }) {
  const max = Math.max(1, ...history.map((frame) => frame.totals.generated));

  return (
    <svg
      viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="Generated load and goodput over time"
      className="h-14 w-full">
      <path
        d={linePath(history, (frame) => frame.totals.generated, max)}
        fill="none"
        stroke="var(--muted-foreground)"
        strokeWidth={1.25}
        strokeDasharray="3 3"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={linePath(history, (frame) => frame.totals.goodput, max)}
        fill="none"
        stroke="var(--primary)"
        strokeWidth={1.75}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function Stat({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg bg-muted/50 px-2.5 py-2">
      <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
      <span className={cn("font-mono text-sm text-foreground", className)}>
        {value}
      </span>
    </div>
  );
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-4">
      <p className="px-2 pb-1 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </p>
      {children}
    </div>
  );
}

export function NodeRow({
  label,
  detail,
  onSelect,
}: {
  label: string;
  detail: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full flex-col items-start gap-0.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-accent">
      <span className="text-sm font-medium text-foreground">{label}</span>
      <span className="text-xs leading-snug text-muted-foreground">
        {detail}
      </span>
    </button>
  );
}
