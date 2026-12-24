"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Icon } from "@iconify/react";
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  Handle,
  Position,
  ReactFlow,
  useReactFlow,
  type EdgeProps,
  type FitViewOptions,
  type NodeProps,
} from "@xyflow/react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import {
  estimateNodeLatency,
  formatLatency,
} from "@/lib/simulation/latency-display";
import { Slider } from "../components/slider";
import { readingOf, type LinkEdge } from "../scene";
import { LoadChart } from "./chart";
import { sizeOf, type PlusGroupNode, type PlusPartNode } from "./system";
import { usePlusContext } from "./use-plus";

export function Tile({
  icon,
  kind,
  size = 32,
}: {
  icon: string;
  kind: string;
  size?: number;
}) {
  return (
    <span
      data-kind={kind}
      className="grid shrink-0 place-items-center rounded-[9px] bg-(--tint) text-(--tint-text)"
      style={{ width: size, height: size }}>
      <Icon icon={icon} width={size * 0.56} height={size * 0.56} />
    </span>
  );
}

function PartView({ id, data, selected }: NodeProps<PlusPartNode>) {
  const { tall, frame, run, second } = usePlusContext();
  const now = frame?.nodes[id];
  const reading = readingOf(data.preset, now);
  const config = run.configs.find((item) => item.id === id);
  const p99 = now ? estimateNodeLatency(now)?.p99 : null;
  const alert = reading.health === "hot" || reading.health === "warm";
  const source = data.preset === "client";
  // Outside services have no limit, so they show calls and not a load.
  const unlimited = !source && config && !Number.isFinite(config.capacity);
  return (
    <div
      data-health={reading.health}
      style={sizeOf(data.preset)}
      className={`node plus-card flex flex-col rounded-[14px] border bg-card p-3 ${selected ? "is-selected" : ""}`}>
      {!source && (
        <Handle type="target" position={tall ? Position.Top : Position.Left} />
      )}
      <div className="flex items-center gap-2.5">
        <Tile icon={data.icon} kind={data.kind} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm leading-4.5 font-semibold">
            {data.label}
          </div>
          <div className="truncate text-xs leading-4 text-muted-foreground">
            {data.type}
            {p99 ? ` · p99 ${formatLatency(p99)}` : ""}
          </div>
        </div>
        {config && config.instances > 1 && (
          <span
            title={`${config.instances} copies`}
            className="self-start rounded-md bg-(--track) px-1.5 text-xs leading-5 font-medium">
            ×{config.instances}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-baseline justify-between">
        <span
          className={`text-base leading-5 font-semibold ${alert ? "text-(--health-text)" : ""}`}>
          {unlimited && reading.health !== "hot" ? reading.rate : reading.value || "–"}
        </span>
        {reading.load !== null && !unlimited && (
          <span className="text-xs text-muted-foreground">{reading.rate}</span>
        )}
      </div>
      {config && run.frames.length > 0 && (
        <LoadChart
          id={id}
          frames={run.frames}
          config={config}
          second={second}
          className="mt-2 min-h-0 flex-1"
        />
      )}
      <Handle type="source" position={tall ? Position.Bottom : Position.Right} />
    </div>
  );
}

function AreaView({ data }: NodeProps<PlusGroupNode>) {
  return (
    <div className="size-full rounded-[20px] border border-border bg-[color-mix(in_oklch,var(--foreground)_2.5%,transparent)] px-5 pt-3 text-[13px] font-medium text-muted-foreground">
      {data.label}
    </div>
  );
}

const ARROW = "-7,-4 0,0 -7,4";

function LinkView({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<LinkEdge>) {
  const { tall, frame, playing, setShare } = usePlusContext();
  const [hover, setHover] = useState(false);
  // Points sit half outside the card, so the line starts at the card's edge.
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX: tall ? sourceX : sourceX - 5,
    sourceY: tall ? sourceY - 5 : sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 14,
    offset: 14,
  });
  const now = frame?.edges[id];
  const flow = now?.flow ?? 0;
  const refused = now && now.rejected >= 0.5 ? "" : undefined;
  const width = 1.5 + Math.min(1, Math.sqrt(flow / 8000)) * 2.5;
  const share = data?.share ?? 1;
  return (
    <>
      <g
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}>
        <BaseEdge
          path={path}
          interactionWidth={24}
          className="link"
          data-refused={refused}
          style={{ "--width": `${width}px` } as React.CSSProperties}
        />
        {playing && flow >= 0.5 && (
          <path d={path} className="flow" data-refused={refused} />
        )}
      </g>
      <polygon
        points={ARROW}
        transform={`translate(${targetX + (tall ? 0 : 3)} ${targetY + (tall ? 3 : 0)}) rotate(${tall ? 90 : 0})`}
        fill={refused === "" ? "var(--hot-fill)" : "var(--line)"}
      />
      <EdgeLabelRenderer>
        <div
          className="nodrag nopan absolute text-xs"
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: selected ? "all" : "none",
            zIndex: selected ? 10 : 0,
          }}>
          {selected ? (
            <div className="panel w-52 p-3 text-[13px]">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Sends on</span>
                <span className="font-medium">
                  {Math.round(share * 100)}% of requests
                </span>
              </div>
              <Slider
                label="Share of requests"
                valueText={`${Math.round(share * 100)} percent`}
                value={Math.round(share * 100)}
                min={0}
                max={100}
                step={5}
                onChange={(value) => setShare(id, value / 100)}
                className="mt-1 w-full"
              />
            </div>
          ) : (
            (hover || share < 1) && (
              <span className="rounded-md border border-border bg-card px-1.5 py-0.5 font-medium">
                {hover
                  ? `${formatRateCompact(flow)}/s`
                  : `${Math.round(share * 100)}%`}
              </span>
            )
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const nodeTypes = { part: PartView, area: AreaView };
const edgeTypes = { link: LinkView };

const PANEL = 336;

export function PlusCanvas({ top, bottom }: { top: number; bottom: number }) {
  const plus = usePlusContext();
  const { fitView, getNodesBounds, getViewport, setViewport } = useReactFlow();
  const box = useRef<HTMLDivElement>(null);
  const side = plus.tall ? 16 : 40;
  const viewWith = (right: number): FitViewOptions => ({
    maxZoom: 1.25,
    padding: {
      top: `${top}px`,
      bottom: `${bottom}px`,
      left: `${side}px`,
      right: `${right}px`,
    },
  });
  const duration = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250;

  // Something new may land behind a panel, so bring everything into view.
  // The settings open on the right, so a selected component moves beside them.
  const count = plus.nodes.length;
  const chosen = plus.selected?.id;
  const shown = useRef(count);
  const showAll = useEffectEvent(() =>
    fitView({
      ...viewWith(chosen && !plus.tall ? PANEL + 16 : side),
      duration: duration(),
    }),
  );
  const uncover = useEffectEvent((id: string) => {
    if (plus.tall || !box.current) return;
    const { x, width } = getNodesBounds([id]);
    const at = getViewport();
    const over =
      (x + width) * at.zoom + at.x - (box.current.clientWidth - PANEL);
    if (over > 0) setViewport({ ...at, x: at.x - over }, { duration: duration() });
  });
  useEffect(() => {
    if (count > shown.current) showAll();
    else if (chosen) uncover(chosen);
    shown.current = count;
  }, [count, chosen]);

  return (
    <div ref={box} className="absolute inset-0">
      <ReactFlow
        nodes={plus.nodes}
        edges={plus.edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={plus.onNodesChange}
        onEdgesChange={plus.onEdgesChange}
        onConnect={plus.connect}
        onNodeDragStart={() => plus.remember("move")}
        onBeforeDelete={async () => {
          plus.remember("remove");
          return true;
        }}
        deleteKeyCode={["Backspace", "Delete"]}
        elevateNodesOnSelect={false}
        elevateEdgesOnSelect={false}
        minZoom={0.25}
        maxZoom={2}
        fitView
        fitViewOptions={viewWith(side)}
        className="bg-(--canvas)!">
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.5}
          color="color-mix(in oklch, var(--line) 50%, transparent)"
        />
      </ReactFlow>
    </div>
  );
}
