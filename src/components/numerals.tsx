"use client";

import "./diagram-preview.css";
import "./numerals.css";
import { useRef, useState, type PointerEvent } from "react";
import { componentCatalog } from "@/lib/catalog/components";
import { DIGIT, linkStates, systemOf } from "@/lib/numerals";
import { kindOf } from "@/lib/topology/kinds";
import { LogoAt } from "./logo";

const SIZE = 84;
const ROOM = SIZE / 2 + 14;
// Less than this is a click with an unsteady hand.
const DRAG = 5;

const sources = ["browser", "mobile-app", "client", "desktop-app", "iot-device"];
const products = [
  "redis", "nextjs-server", "postgresql", "kafka", "anthropic", "stripe",
  "supabase", "cloudflare-cdn", "mongodb", "rabbitmq", "clickhouse",
];
const find = (id: string) => {
  const found = componentCatalog.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown component: ${id}`);
  return found;
};

function cast(text: string) {
  const system = systemOf(text);
  let source = 0;
  let product = 0;
  const parts = system.parts.map((_, i) =>
    find(system.starts.includes(i) ? sources[source++] : products[product++ % products.length]),
  );
  return { system, parts };
}

// An error's number as a system that runs. Its parts can be moved, and taken
// down to see what stops.
export function Numerals({ text }: { text: "404" | "500" }) {
  const [{ system, parts }] = useState(() => cast(text));
  const [places, setPlaces] = useState(system.parts);
  // An error starts with something already broken.
  const [down, setDown] = useState<ReadonlySet<number>>(() => new Set(text === "500" ? [2] : []));
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ part: number; dx: number; dy: number; x: number; y: number; moved: boolean } | null>(null);
  const states = linkStates(system, down);
  const width = text.length * DIGIT.width + (text.length - 1) * DIGIT.gap;

  const pointOf = (event: PointerEvent) =>
    new DOMPoint(event.clientX, event.clientY).matrixTransform(
      svg.current!.getScreenCTM()!.inverse(),
    );
  const toggle = (part: number) => {
    const next = new Set(down);
    if (!next.delete(part)) next.add(part);
    setDown(next);
  };
  const start = (event: PointerEvent, part: number) => {
    if (event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const { x, y } = pointOf(event);
    drag.current = { part, dx: places[part].x - x, dy: places[part].y - y, x, y, moved: false };
  };
  const move = (event: PointerEvent) => {
    const held = drag.current;
    if (!held) return;
    const { x, y } = pointOf(event);
    held.moved ||= Math.hypot(x - held.x, y - held.y) > DRAG;
    if (!held.moved) return;
    setPlaces(places.map((place, i) => (i === held.part ? { x: x + held.dx, y: y + held.dy } : place)));
  };
  const stop = () => {
    if (drag.current && !drag.current.moved) toggle(drag.current.part);
    drag.current = null;
  };

  return (
    <svg
      ref={svg}
      role="group"
      aria-label={`${text}, drawn as a system`}
      data-live
      viewBox={`${-ROOM} ${-ROOM} ${width + ROOM * 2} ${DIGIT.height + ROOM * 2}`}
      className="numerals drawing w-full overflow-visible select-none">
      {system.links.map(({ from, to }, i) => (
        <path
          key={i}
          d={`M${places[from].x} ${places[from].y}L${places[to].x} ${places[to].y}`}
          pathLength={1}
          strokeDasharray={1}
          strokeWidth={SIZE - 16}
          strokeLinecap="round"
          style={{ "--i": i } as React.CSSProperties}
          className={`band fill-none ${states[i] === "flows" ? "stroke-[color-mix(in_oklch,var(--primary)_18%,var(--canvas))] dark:stroke-[color-mix(in_oklch,var(--primary)_27%,var(--canvas))]" : states[i] === "lost" ? "stroke-(--hot-tint)" : "stroke-(--track)"}`}
        />
      ))}
      {system.links.map(({ from, to }, i) =>
        states[i] === "idle" ? null : (
          <path
            key={i}
            d={`M${places[from].x} ${places[from].y}L${places[to].x} ${places[to].y}`}
            className={`traffic ${states[i] === "lost" ? "lost" : ""}`}
          />
        ),
      )}
      {parts.map(({ label, icon, category }, i) => {
        const { x, y } = places[i];
        const off = down.has(i);
        return (
          <g
            key={i}
            role="button"
            tabIndex={0}
            aria-pressed={off}
            aria-label={`${label}, ${off ? "down" : "running"}`}
            data-kind={kindOf(category)}
            style={{ "--i": i } as React.CSSProperties}
            className="part text-(--tint-text)"
            onPointerDown={(event) => start(event, i)}
            onPointerMove={move}
            onPointerUp={stop}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              toggle(i);
            }}>
            <title>{label}</title>
            <rect
              x={x - SIZE / 2}
              y={y - SIZE / 2}
              width={SIZE}
              height={SIZE}
              rx={24}
              strokeWidth={off ? 3 : 1.5}
              strokeDasharray={off ? "7 6" : undefined}
              className={`face ${off ? "fill-(--hot-tint) stroke-(--hot-fill)" : "fill-(--raised) stroke-border"}`}
            />
            <g opacity={off ? 0.35 : 1}>
              <LogoAt icon={icon} x={x} y={y} size={42} />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
