"use client";

import { memo, useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  useViewportStore,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";
import { useEdgeRoute } from "@/features/canvas/edges/edge-routes";
import type { TopologyEdgeData } from "@/lib/topology/types";
import { perSecond } from "../recording";
import { usePlayback, useWorkspace } from "../use-workspace";

type LinkEdge = Edge<TopologyEdgeData, "component">;

const VISIBLE_RATE = 0.5;
const FAR = 0.45;
const ANGLE = { left: 0, right: 180, top: 90, bottom: 270 };

// How much of its source's traffic a link takes. A splitter shares one stream
// between its links, and everything else decides link by link.
export function useShare(id: string) {
  const { run, configs } = useWorkspace();
  const edge = run.graph.edges.find((item) => item.id === id);
  if (!edge) return { share: 1, splits: false };
  const splits = configs.get(edge.source)?.fanout === "split";
  if (!splits) return { share: edge.share, splits };
  const total = run.graph.edges
    .filter((item) => item.source === edge.source)
    .reduce((sum, item) => sum + item.share, 0);
  return { share: total > 0 ? edge.share / total : 0, splits };
}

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

export const Link = memo(function Link({
  id,
  source,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<LinkEdge>) {
  const { run, configs } = useWorkspace();
  const second = usePlayback((s) => s.second);
  const playing = usePlayback((s) => s.playing);
  const far = useViewportStore((s) => s.transform[2] < FAR);
  const [hover, setHover] = useState(false);
  const { share } = useShare(id);
  const { path, labelX, labelY } = useEdgeRoute({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    offset: 0,
  });

  const now = run.frames[second - 1]?.edges[id];
  const flow = now?.flow ?? 0;
  const hot = !!now && now.rejected >= VISIBLE_RATE;
  const open = now?.breaker === "open";
  const probing = now?.breaker === "half-open";
  const waits =
    data?.style !== "async" && configs.get(source)?.role !== "queue";
  const width = 1.5 + Math.min(1, Math.sqrt(flow / 8000)) * 2.5;
  const direction = data?.direction ?? "forward";
  const retrying = !!now && now.retry >= VISIBLE_RATE;

  const chip = [
    data?.label,
    share < 0.995 && `${Math.round(share * 100)}%`,
    (hover || selected) && perSecond(flow),
    retrying && `+${perSecond(now.retry)} retries`,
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
          data-open={open || undefined}
          data-async={!waits || undefined}
          style={{ "--width": `${width}px` } as React.CSSProperties}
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
      {!far && (chip.length > 0 || open || probing) && (
        <EdgeLabelRenderer>
          <div
            className="pointer-events-none absolute flex flex-col items-center gap-1 text-[13px] leading-4.5 whitespace-nowrap"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              zIndex: hover || selected ? 10 : 0,
            }}>
            {chip.length > 0 && (
              <span className="rounded-md border border-border bg-card px-1.5 py-0.5 font-medium">
                {chip.join(" · ")}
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
