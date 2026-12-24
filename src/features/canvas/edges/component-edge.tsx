"use client";

import { useRef, useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  Position,
  useViewportStore,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";
import { Activity, Ban } from "lucide-react";
import type { TopologyEdgeData, TopologyNodeData } from "@/lib/topology/types";
import { formatRateCompact } from "@/lib/simulation/capacity";
import {
  DOWNSTREAM_FAILURE,
  failureTints,
  strokeWidthFor,
} from "@/lib/simulation/flow-visuals";
import { cn } from "@/lib/utils";
import { MAX_LABEL_LENGTH } from "@/lib/topology/limits";
import { useThrottledSimulation } from "@/features/run/hooks/use-throttled-simulation";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useRegisterEdgeGeometry } from "./edge-geometry";
import { useEdgeRoute } from "./edge-routes";

type ComponentEdgeType = Edge<TopologyEdgeData, "component">;

const RATE_THRESHOLD = 0.5;

// Below this zoom the rate chips would crowd the lines, the same point where
// nodes drop their detail rows.
const DETAIL_ZOOM = 0.6;

// A label sits on the line. Anything else stacks below it, one item high at a
// time, so the status never covers the label.
const LABEL_STACK = 24;
const STACK_ITEM = 20;

const ARROW = { length: 8, half: 4.5, gap: 2 };

// The angle that points an arrow toward the node its handle belongs to.
const ARROW_ANGLE: Record<Position, number> = {
  [Position.Left]: 0,
  [Position.Right]: 180,
  [Position.Top]: 90,
  [Position.Bottom]: 270,
};

// Drawn by the edge, not by React Flow's markers, which scale with the
// stroke and so grow huge on busy edges.
function Arrowhead({
  x,
  y,
  position,
  color,
}: {
  x: number;
  y: number;
  position: Position;
  color: string;
}) {
  const back = -ARROW.gap - ARROW.length;
  return (
    <polygon
      points={`${back},${-ARROW.half} ${-ARROW.gap},0 ${back},${ARROW.half}`}
      transform={`translate(${x} ${y}) rotate(${ARROW_ANGLE[position]})`}
      style={{ fill: color, pointerEvents: "none" }}
    />
  );
}

export function ComponentEdge({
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
}: EdgeProps<ComponentEdgeType>) {
  const updateEdgeLabel = useTopologyStore((s) => s.updateEdgeLabel);
  const readOnly = useTopologyStore((s) => s.readOnly);

  // Parallel edges between the same two nodes are spread apart.
  const offset = useTopologyStore((s) => {
    const siblings = s.edges.filter(
      (e) =>
        (e.source === source && e.target === target) ||
        (e.source === target && e.target === source),
    );
    if (siblings.length < 2) return 0;
    const index = siblings.findIndex((e) => e.id === id);
    return (index - (siblings.length - 1) / 2) * 28;
  });

  const sourceCategory = useTopologyStore((s) => {
    const node = s.nodes.find((n) => n.id === source);
    return node && "category" in node.data
      ? (node.data as TopologyNodeData).category
      : undefined;
  });

  const flow =
    useThrottledSimulation((s) => s.frame?.edges[id] ?? null) ?? null;

  // Only a boolean is selected, so the edge re-renders when the zoom crosses
  // the threshold and not on every zoom step.
  const detailed = useViewportStore((s) => s.transform[2] >= DETAIL_ZOOM);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data?.label ?? "");
  // Enter and blur can both fire; only the first one counts.
  const settledRef = useRef(false);

  const { path, labelX, labelY } = useEdgeRoute({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    offset,
  });

  const colorVar = sourceCategory
    ? `--cat-${sourceCategory}`
    : "--border-strong";
  useRegisterEdgeGeometry(id, path, colorVar);

  const isAsync = data?.style === "async";
  const edgeColor = `var(${colorVar})`;

  // An open breaker passes nothing, and a half-open one is probing.
  const breaker = flow?.breaker ?? "off";
  const open = breaker === "open";
  const probing = breaker === "half-open";

  const tints = flow
    ? failureTints(flow.flow, flow.failed, flow.rejected)
    : null;
  const withDownstream =
    tints && tints.downstream > 0
      ? `color-mix(in oklch, ${DOWNSTREAM_FAILURE} ${tints.downstream}%, ${edgeColor})`
      : edgeColor;
  const flowColor =
    tints && tints.rejected > 0
      ? `color-mix(in oklch, var(--destructive) ${tints.rejected}%, ${withDownstream})`
      : withDownstream;
  const breakerColor = open
    ? "var(--muted-foreground)"
    : probing
      ? DOWNSTREAM_FAILURE
      : flowColor;
  const stroke = selected ? "var(--primary)" : breakerColor;
  const width = strokeWidthFor(flow?.flow ?? 0) + (selected ? 0.5 : 0);

  const direction = data?.direction ?? "forward";
  const arrowAtTarget =
    direction === "forward" || direction === "bidirectional";
  const arrowAtSource = direction === "bidirectional";

  const rate = flow && flow.flow >= RATE_THRESHOLD ? flow : null;
  const showRate = detailed && rate !== null && !open;
  const retrying = rate !== null && rate.retry >= RATE_THRESHOLD;
  const showStatus = showRate || open || probing;
  const hasLabel = Boolean(data?.label) || editing;

  function startEditing() {
    settledRef.current = false;
    setDraft(data?.label ?? "");
    setEditing(true);
  }

  function cancel() {
    settledRef.current = true;
    setEditing(false);
  }

  function commit() {
    if (settledRef.current) return;
    settledRef.current = true;
    const next = draft.trim();
    if (next !== (data?.label ?? "")) updateEdgeLabel(id, next);
    setEditing(false);
  }

  return (
    <>
      <BaseEdge
        path={path}
        className={probing ? "animate-pulse" : undefined}
        style={{
          stroke,
          strokeWidth: width,
          strokeDasharray: open ? "2 5" : isAsync ? "6 4" : undefined,
          strokeLinecap: open ? "round" : undefined,
          filter: `drop-shadow(0 0 ${selected ? 4 : 2}px color-mix(in oklch, ${stroke} ${
            selected ? 55 : 30
          }%, transparent))`,
        }}
      />
      {arrowAtTarget && (
        <Arrowhead
          x={targetX}
          y={targetY}
          position={targetPosition}
          color={stroke}
        />
      )}
      {arrowAtSource && (
        <Arrowhead
          x={sourceX}
          y={sourceY}
          position={sourcePosition}
          color={stroke}
        />
      )}
      <EdgeLabelRenderer>
        <div
          className="nodrag nopan pointer-events-auto absolute"
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (!readOnly) startEditing();
          }}>
          {editing ? (
            <input
              autoFocus
              value={draft}
              maxLength={MAX_LABEL_LENGTH}
              onChange={(e) => setDraft(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commit();
                if (e.key === "Escape") cancel();
              }}
              aria-label="Connection label"
              className="w-28 rounded-md border border-border bg-card px-1.5 py-0.5 text-center text-[11px] text-foreground outline-none"
            />
          ) : (
            data?.label && (
              <span className="rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] whitespace-nowrap text-muted-foreground shadow-sm">
                {data.label}
              </span>
            )
          )}
        </div>
        {showStatus && (
          <div
            className="pointer-events-none absolute flex flex-col items-center gap-1"
            style={{
              transform: `translate(-50%, 0) translate(${labelX}px, ${
                labelY + (hasLabel ? LABEL_STACK : 0) - STACK_ITEM / 2
              }px)`,
            }}>
            {showRate && rate && (
              <span className="flex items-center gap-1.5 rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[11px] whitespace-nowrap text-muted-foreground tabular-nums shadow-sm">
                <span className="text-foreground">
                  {formatRateCompact(rate.flow)}/s
                </span>
                {retrying && (
                  <span className="text-amber-600 dark:text-amber-400">
                    +{formatRateCompact(rate.retry)} retry
                  </span>
                )}
              </span>
            )}
            {(open || probing) && (
              <span
                className={cn(
                  "flex items-center gap-1 rounded-md border bg-card px-1.5 py-0.5 text-[10px] font-semibold tracking-wide whitespace-nowrap uppercase shadow-sm",
                  open
                    ? "border-destructive/40 text-destructive"
                    : "border-amber-500/40 text-amber-600 dark:text-amber-400",
                )}>
                {open ? <Ban size={10} /> : <Activity size={10} />}
                {open ? "open" : "half-open"}
              </span>
            )}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
}
