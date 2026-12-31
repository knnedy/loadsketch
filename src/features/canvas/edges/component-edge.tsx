"use client";

import { memo, useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";
import type { TopologyEdgeData } from "@/lib/topology/types";
import { perSecond } from "@/lib/simulation/recording";
import { useRun, useShare } from "@/features/run/run-provider";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useDetail } from "../hooks/use-detail";
import { useEdgeRoute } from "./edge-routes";

type LinkEdge = Edge<TopologyEdgeData, "component">;

// What a label leaves free between two cards, and what it needs at least.
// From further away the letters are larger, so the least is too.
const LABEL = { margin: 2, least: { simple: 70, other: 56 } };
// A "/" is a place to break a line, unless this follows it.
const whole = (rate: string) => rate.replace("/", "/\u2060");
const VISIBLE_RATE = 0.5;
const ANGLE = { left: 0, right: 180, top: 90, bottom: 270 };

function Arrow({
  x,
  y,
  side,
  hot,
}: {
  x: number;
  y: number;
  side: keyof typeof ANGLE;
  hot: boolean;
}) {
  return (
    <polygon
      points="-9,-4.5 -1,0 -9,4.5"
      transform={`translate(${x} ${y}) rotate(${ANGLE[side]})`}
      className="arrow"
      data-refused={hot || undefined}
    />
  );
}

export const ComponentEdge = memo(function ComponentEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<LinkEdge>) {
  const now = useRun((s) => s.run.frames[s.second - 1]?.edges[id]);
  const queued = useRun((s) => s.parts.get(source)?.role === "queue");
  const playing = useRun((s) => s.playing);
  const detail = useDetail();
  const aside = useTopologyStore((s) => s.aside.has(source));
  const [hover, setHover] = useState(false);
  const { share: usual } = useShare(id);
  const share = now?.part ?? usual;
  const { path, labelX, labelY } = useEdgeRoute({
    source,
    target,
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const flow = now?.flow ?? 0;
  const hot = !!now && now.rejected >= VISIBLE_RATE;
  const hurt = !hot && !!now && now.failed >= VISIBLE_RATE;
  const step = useRun((s) => s.moment?.steps.get(id) ?? 0);
  const open = now?.breaker === "open";
  const unused = now?.part === 0;
  const probing = now?.breaker === "half-open";
  const waits = data?.style !== "async" && !queued;
  const width = 1.5 + Math.min(1, Math.sqrt(flow / 8000)) * 2.5;
  const direction = data?.direction ?? "forward";
  const retrying = !!now && now.retry >= VISIBLE_RATE;

  // Cards are drawn over labels, so between two of them a long one wraps.
  const between = sourcePosition === "right" && targetPosition === "left" ? targetX - sourceX : 0;
  const maxWidth = between > 0 ? Math.max(between - LABEL.margin * 2, LABEL.least[detail === "simple" ? "simple" : "other"]) : undefined;

  // Narrower sides leave room for a rate like +13.1K/s on one line.
  const tight = retrying && maxWidth !== undefined && maxWidth < 70;

  const chip = [
    data?.label,
    (share < 0.995 || now?.part !== undefined) &&
      `${Number((share * 100).toPrecision(share < 0.01 ? 1 : 2))}%`,
    now && !unused && (hover || selected) && whole(perSecond(flow)),
    retrying && (queued ? `${whole(perSecond(now.retry))} back` : `+${whole(perSecond(now.retry))} retries`),
  ].filter(Boolean);

  return (
    <>
      <g
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}>
        <BaseEdge
          path={path}
          interactionWidth={24}
          className="link"
          data-refused={hot || undefined}
          data-hurt={hurt || undefined}
          data-open={open || undefined}
          data-unused={unused || undefined}
          data-async={!waits || undefined}
          data-aside={aside || undefined}
          style={{ "--width": `${width}px`, "--step": step } as React.CSSProperties}
        />
        {playing && !open && flow >= VISIBLE_RATE && (
          <path d={path} className="flow" data-refused={hot || undefined} />
        )}
      </g>
      {direction !== "none" && (
        <Arrow x={targetX} y={targetY} side={targetPosition} hot={hot} />
      )}
      {direction === "bidirectional" && (
        <Arrow x={sourceX} y={sourceY} side={sourcePosition} hot={hot} />
      )}
      {detail !== "logo" && (chip.length > 0 || open || probing) && (
        <EdgeLabelRenderer>
          <div
            data-aside={aside || undefined}
            className={`pointer-events-none absolute flex w-max flex-col items-center gap-1 text-center hyphens-auto wrap-anywhere ${detail === "simple" ? "text-sm" : "text-xs"}`}
            style={{
              maxWidth,
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              zIndex: hover || selected ? 10 : 0,
            }}>
            {chip.length > 0 && (
              <span className={`rounded-md border border-border bg-card py-0.5 font-medium ${tight ? "px-0.5 tracking-tight" : "px-1.5"}`}>
                <span className={hover || selected ? "" : "line-clamp-3"}>{chip.join("\u00a0· ")}</span>
              </span>
            )}
            {(open || probing) && (
              <span
                data-health={open ? "hot" : "warm"}
                className="rounded-md border border-(--health) bg-card px-1.5 py-0.5 font-medium text-(--health-text)">
                {open ? "Breaker open" : "Breaker testing"}
              </span>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});
