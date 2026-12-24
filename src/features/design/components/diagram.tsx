"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import type { Frame, SimGraph } from "@/lib/simulation/types";
import {
  healthOf,
  NODE,
  nodeById,
  SCENE,
  sceneEdges,
  sceneNodes,
} from "../scene";
import { ComponentCard } from "./component-card";
import { prepare, useAnimation } from "./use-animation";

type Point = [number, number];
type Curve = [Point, Point, Point, Point];

function curveOf(sourceId: string, targetId: string): Curve {
  const a = nodeById.get(sourceId)!;
  const b = nodeById.get(targetId)!;
  if (a.x === b.x) {
    const x = a.x + NODE.width / 2;
    const from = a.y + NODE.height;
    const reach = (b.y - from) / 2;
    return [
      [x, from],
      [x, from + reach],
      [x, b.y - reach],
      [x, b.y],
    ];
  }
  const x1 = a.x + NODE.width;
  const y1 = a.y + NODE.height / 2;
  const y2 = b.y + NODE.height / 2;
  const reach = Math.max(24, (b.x - x1) * 0.62);
  return [
    [x1, y1],
    [x1 + reach, y1],
    [b.x - reach, y2],
    [b.x, y2],
  ];
}

const curves = new Map(
  sceneEdges.map((edge) => [edge.id, curveOf(edge.source, edge.target)]),
);

function at([a, b, c, d]: Curve, t: number): Point {
  const u = 1 - t;
  const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [
    w[0] * a[0] + w[1] * b[0] + w[2] * c[0] + w[3] * d[0],
    w[0] * a[1] + w[1] * b[1] + w[2] * c[1] + w[3] * d[1],
  ];
}

const MARGIN = 60;
const TAIL = 12;

export function Diagram({
  graph,
  frames,
  moving,
  selected = null,
  onSelect,
  inset = { top: 0, right: 0, bottom: 0, left: 0 },
  className = "",
}: {
  graph: SimGraph;
  frames: Frame[];
  moving: boolean;
  selected?: string | null;
  onSelect?: (id: string) => void;
  inset?: { top: number; right: number; bottom: number; left: number };
  className?: string;
}) {
  // The canvas reads theme colours, so it has to redraw when they change.
  useTheme();
  const box = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLCanvasElement>(null);
  const [pan, setPan] = useState(0);
  const [size, setSize] = useState({ width: 1400, height: 760 });

  useLayoutEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ width, height });
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const roomX = size.width - inset.left - inset.right;
  const roomY = size.height - inset.top - inset.bottom;
  // On a phone it keeps a readable size and can be dragged sideways.
  const scale = Math.max(
    0.62,
    Math.min(1.1, (roomX - 48) / SCENE.width, (roomY - 40) / SCENE.height),
  );
  const slack = roomX - SCENE.width * scale;
  const hidden = Math.max(0, 28 - slack);
  const left =
    inset.left + (slack < 0 ? slack - 14 + Math.min(pan, hidden) : slack / 2);
  const top = inset.top + (roomY - SCENE.height * scale) / 2;
  const frame = frames.at(-1);

  useAnimation((seconds) => {
    const width = SCENE.width + MARGIN * 2;
    const height = SCENE.height + MARGIN * 2;
    const ctx = prepare(layer.current, width, height, scale);
    if (!ctx || !layer.current) return;
    const style = getComputedStyle(layer.current);
    const line = style.getPropertyValue("--edge");
    const comet = style.getPropertyValue("--comet");
    ctx.translate(MARGIN, MARGIN);

    ctx.lineCap = "round";
    for (const edge of sceneEdges) {
      const curve = curves.get(edge.id)!;
      const [a, b, c, d] = curve;
      ctx.strokeStyle = line;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.bezierCurveTo(...b, ...c, ...d);
      ctx.stroke();

      const flow = frame?.edges[edge.id];
      if (!flow || flow.flow < 0.5) continue;
      const lost = flow.rejected / Math.max(1, flow.flow + flow.retry);
      const length = Math.hypot(d[0] - a[0], d[1] - a[1]);
      const speed = 130 / Math.max(60, length);
      // Busier links carry more requests, spaced so each stays visible.
      const count = Math.max(
        1,
        Math.round((length / 62) * (0.5 + Math.log10(1 + flow.flow) * 0.28)),
      );

      for (let i = 0; i < count; i++) {
        const turn = seconds * speed + i / count;
        const progress = turn % 1;
        const trip = Math.floor(turn) * count + i;
        // The share of red requests matches the share really refused.
        const refused = lost > 0 && ((trip * 0.618) % 1 + 1) % 1 < lost;
        const color = refused ? "rgb(255,86,72)" : comet;
        const tail = Math.min(0.5, 34 / length);
        ctx.lineCap = "butt";
        ctx.strokeStyle = color;
        for (let s = 0; s < TAIL; s++) {
          const from = progress - (tail * (s + 1)) / TAIL;
          if (from < 0) break;
          ctx.globalAlpha = 0.85 * (1 - s / TAIL) ** 2;
          ctx.lineWidth = 2.6 - (s / TAIL) * 1.6;
          ctx.beginPath();
          ctx.moveTo(...at(curve, from));
          ctx.lineTo(...at(curve, progress - (tail * s) / TAIL));
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(...at(curve, progress), 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      if (lost > 0) {
        // Refused requests bounce off the entrance and fall away.
        const vertical = a[0] === d[0];
        for (let i = 0; i < 6; i++) {
          const life = (seconds * 0.95 + i / 6) % 1;
          const side = i % 2 ? 1 : -1;
          const kick = 26 + ((i * 37) % 30);
          const x = d[0] + (vertical ? side * kick * 1.7 * life : -kick * life);
          const y = d[1] - 8 - 46 * life + 92 * life * life;
          ctx.globalAlpha = (1 - life) ** 1.2;
          ctx.fillStyle = "rgb(255,86,72)";
          ctx.beginPath();
          ctx.arc(x, y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }
  }, layer, moving);

  return (
    <div
      ref={box}
      onPointerMove={(event) => {
        if (slack >= 0 || !event.buttons) return;
        const { movementX } = event;
        setPan((now) => Math.min(hidden, Math.max(0, now + movementX)));
      }}
      className={`canvas relative touch-pan-y overflow-hidden ${className}`}>
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ transform: `translate(${left}px, ${top}px) scale(${scale})` }}>
        {sceneNodes.map((node) => {
          const health = healthOf(frame?.nodes[node.id]);
          return (
            <span
              key={node.id}
              aria-hidden
              className="heat"
              data-health={health}
              style={{
                left: node.x + NODE.width / 2,
                top: node.y + NODE.height / 2,
              }}
            />
          );
        })}
        <canvas
          ref={layer}
          aria-hidden
          className="pointer-events-none absolute max-w-none"
          style={{
            left: -MARGIN,
            top: -MARGIN,
            width: SCENE.width + MARGIN * 2,
            height: SCENE.height + MARGIN * 2,
          }}
        />
        {sceneEdges.flatMap((edge) => {
          const [start, , , end] = curves.get(edge.id)!;
          return [start, end].map(([x, y], i) => (
            <span
              key={`${edge.id}${i}`}
              aria-hidden
              className="port absolute z-10 size-2.5 -translate-1/2 rounded-full"
              style={{ left: x, top: y }}
            />
          ));
        })}
        {sceneNodes.map((node) => (
          <div
            key={node.id}
            className="absolute"
            style={{ left: node.x, top: node.y }}>
            <ComponentCard
              node={node}
              config={graph.nodes.find((item) => item.id === node.id)!}
              frames={frames}
              moving={moving}
              selected={selected === node.id}
              onSelect={onSelect && (() => onSelect(node.id))}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
