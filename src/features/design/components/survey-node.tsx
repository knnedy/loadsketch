"use client";

import { Icon } from "@iconify/react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import type { NodeFrame } from "@/lib/simulation/types";
import {
  healthColor,
  healthLine,
  healthOf,
  NODE_HEIGHT,
  NODE_WIDTH,
  type SceneNode,
} from "../scene";

const TRACE_WIDTH = NODE_WIDTH - 2;
const TRACE_HEIGHT = 30;
const LEFT = "polygon(-10% -10%, 72% -10%, 69.5% 30%, 74% 48%, 67% 110%, -10% 110%)";
const RIGHT = "polygon(72% -10%, 110% -10%, 110% 110%, 67% 110%, 74% 48%, 69.5% 30%)";
const CRACK = `M${0.714 * NODE_WIDTH} 0L${0.695 * NODE_WIDTH} ${0.3 * NODE_HEIGHT}L${0.74 * NODE_WIDTH} ${0.48 * NODE_HEIGHT}L${0.681 * NODE_WIDTH} ${NODE_HEIGHT}`;

function trace(values: number[], slots: number) {
  if (values.length < 2) return null;
  const stepX = TRACE_WIDTH / (slots - 1);
  const start = TRACE_WIDTH - (values.length - 1) * stepX;
  const points = values.map(
    (value, i) =>
      `${(start + i * stepX).toFixed(1)} ${(TRACE_HEIGHT - Math.min(1, value) * (TRACE_HEIGHT - 3)).toFixed(1)}`,
  );
  return {
    line: `M${points.join("L")}`,
    area: `M${start} ${TRACE_HEIGHT}L${points.join("L")}L${TRACE_WIDTH} ${TRACE_HEIGHT}Z`,
  };
}

function Face({
  node,
  frame,
  history,
  selected,
}: {
  node: SceneNode;
  frame?: NodeFrame;
  history: number[];
  selected: boolean;
}) {
  const health = healthOf(frame);
  const color = healthColor[health];
  const isClient = node.preset === "client";
  const lost = frame ? frame.dropped : 0;
  const shape = isClient ? null : trace(history, 40);

  return (
    <div
      className="relative h-full overflow-hidden rounded-[10px] border bg-card"
      style={{
        borderColor:
          health === "failing" || health === "strained"
            ? healthLine[health]
            : "var(--input)",
        boxShadow: selected
          ? "0 0 0 2.5px var(--ring), var(--lift)"
          : "var(--lift)",
      }}>
      <div className="flex items-start gap-2 px-2.5 pt-2.5">
        <Icon icon={node.icon} className="brand mt-px size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] leading-tight font-semibold">
            {node.label}
          </div>
          <div
            className="truncate text-[11px] leading-4 text-muted-foreground"
            style={health === "failing" ? { color } : undefined}>
            {health === "failing"
              ? `losing ${formatRateCompact(lost)}/s`
              : frame
                ? `${formatRateCompact(frame.offered)}/s`
                : node.note}
          </div>
        </div>
        {!isClient && frame && (
          <div
            className="title text-[15px] leading-4.5"
            style={health === "flowing" ? undefined : { color }}>
            {Math.round(frame.utilization * 100)}
            <span className="text-[10px]">%</span>
          </div>
        )}
      </div>
      {shape && (
        <svg
          aria-hidden
          viewBox={`0 0 ${TRACE_WIDTH} ${TRACE_HEIGHT}`}
          className="absolute inset-x-0 bottom-0 w-full"
          style={{ color: healthLine[health] }}>
          <path d={shape.area} fill="currentColor" opacity={0.16} />
          <path
            d={shape.line}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          />
        </svg>
      )}
      {isClient && (
        <div className="absolute inset-x-2.5 bottom-2.5 text-[11px] text-muted-foreground">
          {node.note}
        </div>
      )}
    </div>
  );
}

export function SurveyNode({
  node,
  frame,
  history,
  selected = false,
  onSelect,
}: {
  node: SceneNode;
  frame?: NodeFrame;
  history: number[];
  selected?: boolean;
  onSelect?: () => void;
}) {
  const failing = healthOf(frame) === "failing";
  const face = (
    <Face node={node} frame={frame} history={history} selected={selected} />
  );
  const body = (
    <>
      <span
        className="absolute inset-0"
        style={failing ? { clipPath: LEFT } : undefined}>
        {face}
      </span>
      {failing && (
        <>
          <svg
            aria-hidden
            className="absolute inset-0 overflow-visible"
            width={NODE_WIDTH}
            height={NODE_HEIGHT}>
            <path
              d={CRACK}
              transform="translate(1 4)"
              fill="none"
              stroke="var(--fault)"
              strokeWidth={5}
              strokeLinejoin="bevel"
            />
          </svg>
          <span aria-hidden className="slip absolute inset-0">
            <span className="absolute inset-0" style={{ clipPath: RIGHT }}>
              {face}
            </span>
          </span>
        </>
      )}
    </>
  );
  const box = { width: NODE_WIDTH, height: NODE_HEIGHT };

  return onSelect ? (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className="relative block rounded-[10px] text-left"
      style={box}>
      {body}
    </button>
  ) : (
    <div className="relative text-left" style={box}>
      {body}
    </div>
  );
}
