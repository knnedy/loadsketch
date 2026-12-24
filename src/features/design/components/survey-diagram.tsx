"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Frame } from "@/lib/simulation/types";
import { contours } from "@/lib/terrain/contours";
import {
  NODE_HEIGHT,
  NODE_WIDTH,
  nodeById,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  sceneEdges,
  sceneNodes,
} from "../scene";
import { SurveyNode } from "./survey-node";

const RADIUS = 10;

function route(sourceId: string, targetId: string) {
  const a = nodeById.get(sourceId)!;
  const b = nodeById.get(targetId)!;
  if (a.x === b.x) {
    const x = a.x + NODE_WIDTH / 2;
    return `M${x} ${a.y + NODE_HEIGHT}V${b.y}`;
  }
  const x1 = a.x + NODE_WIDTH;
  const y1 = a.y + NODE_HEIGHT / 2;
  const y2 = b.y + NODE_HEIGHT / 2;
  if (y1 === y2) return `M${x1} ${y1}H${b.x}`;
  const middle = (x1 + b.x) / 2;
  const r = Math.min(RADIUS, Math.abs(y2 - y1) / 2);
  const down = Math.sign(y2 - y1);
  return `M${x1} ${y1}H${middle - r}Q${middle} ${y1} ${middle} ${y1 + r * down}V${y2 - r * down}Q${middle} ${y2} ${middle + r} ${y2}H${b.x}`;
}

const routes = new Map(
  sceneEdges.map((edge) => [edge.id, route(edge.source, edge.target)]),
);

function contourColor(level: number) {
  if (level >= 0.85) return "var(--fault)";
  if (level >= 0.65) return "var(--strain-line)";
  return "var(--contour)";
}

export function SurveyDiagram({
  frames,
  running,
  selected,
  onSelect,
  className = "",
}: {
  frames: Frame[];
  running: boolean;
  selected?: string | null;
  onSelect?: (id: string) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1200, height: 520 });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // On a phone the whole scene would be unreadable, so it keeps a legible size
  // and shows its right side, where this design breaks.
  const scale = Math.max(
    0.56,
    Math.min(
      1.15,
      (size.width - 64) / SCENE_WIDTH,
      (size.height - 48) / SCENE_HEIGHT,
    ),
  );
  const slack = size.width - SCENE_WIDTH * scale;
  const left = slack < 0 ? slack - 16 : slack / 2;
  const top = (size.height - SCENE_HEIGHT * scale) / 2;
  const frame = frames.at(-1);

  // The terrain only needs whole percentages, which spares most redraws.
  const loads = sceneNodes
    .map((node) =>
      node.preset === "client"
        ? 0
        : Math.round((frame?.nodes[node.id]?.utilization ?? 0) * 100),
    )
    .join();
  const rings = useMemo(() => {
    const levels = loads.split(",").map(Number);
    return contours(
      sceneNodes.map((node, i) => ({
        x: left / scale + node.x,
        y: top / scale + node.y,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        load: levels[i] / 100,
      })),
      size.width / scale,
      size.height / scale,
    );
  }, [loads, left, top, scale, size]);

  return (
    <div
      ref={ref}
      data-still={!running}
      className={`relative overflow-hidden ${className}`}>
      <svg
        aria-hidden
        className="absolute inset-0 size-full"
        viewBox={`0 0 ${size.width / scale} ${size.height / scale}`}>
        {rings.map(({ level, path }) => (
          <path
            key={level}
            d={path}
            className="contour"
            fill="none"
            stroke={contourColor(level)}
            strokeWidth={level === 0.5 ? 1.5 : 1}
            strokeLinecap="round"
            opacity={level >= 0.65 ? 0.6 : 0.85}
          />
        ))}
      </svg>
      <div
        className="absolute origin-top-left"
        style={{
          width: SCENE_WIDTH,
          height: SCENE_HEIGHT,
          transform: `translate(${left}px, ${top}px) scale(${scale})`,
        }}>
        <svg
          aria-hidden
          className="absolute inset-0 overflow-visible"
          width={SCENE_WIDTH}
          height={SCENE_HEIGHT}>
          {sceneEdges.map((edge) => {
            const flow = frame?.edges[edge.id];
            const losing = (flow?.rejected ?? 0) >= 0.5;
            const width = flow
              ? 3 + Math.min(7, Math.log10(1 + flow.flow) * 1.9)
              : 3;
            const color = losing ? "var(--fault)" : "var(--water)";
            const path = routes.get(edge.id);
            return (
              <g key={edge.id} fill="none" strokeLinecap="round">
                <path d={path} stroke="var(--background)" strokeWidth={width + 5} />
                <path
                  d={path}
                  stroke={flow ? color : "var(--input)"}
                  strokeWidth={width}
                  opacity={flow ? 0.28 : 1}
                />
                {flow && flow.flow > 0.5 && (
                  <path
                    d={path}
                    className="flowing"
                    stroke={color}
                    strokeWidth={Math.max(2, width * 0.4)}
                  />
                )}
              </g>
            );
          })}
        </svg>
        {sceneNodes.map((node) => (
          <div
            key={node.id}
            className="absolute"
            style={{ left: node.x, top: node.y }}>
            <SurveyNode
              node={node}
              frame={frame?.nodes[node.id]}
              history={frames.map((f) => f.nodes[node.id]?.utilization ?? 0)}
              selected={selected === node.id}
              onSelect={onSelect && (() => onSelect(node.id))}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
