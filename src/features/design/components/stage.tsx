"use client";

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Icon } from "@iconify/react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import type { Frame, SimGraph } from "@/lib/simulation/types";
import { glide, targetOf, type Concept, type View } from "../concepts/view";
import { sceneNodes } from "../scene";
import { statusOf } from "./component-card";
import { prepare } from "./use-animation";

export interface Inset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const MIN_SCALE = 0.56;
const MAX_FIT = 1.25;
const MAX_FOCUS = 1.8;
const PHONE = 640;

interface Camera {
  x: number;
  y: number;
  scale: number;
}

// Draws one concept full size. Names are HTML on top, so they stay readable
// text, and each component is a real button.
export function Stage({
  concept,
  graph,
  frame,
  moving,
  focus = null,
  onSelect,
  inset,
  only = false,
}: {
  concept: Concept;
  graph: SimGraph;
  frame: Frame | undefined;
  moving: boolean;
  focus?: string | null;
  onSelect?: (id: string) => void;
  inset: Inset;
  // Show only the focused component's name.
  only?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const labels = useRef(new Map<string, HTMLDivElement>());
  const view = useRef<View | null>(null);
  const camera = useRef<Camera | null>(null);
  const seconds = useRef(20);
  const wake = useRef<() => void>(() => {});
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [pan, setPan] = useState(0);
  const target = useMemo(() => targetOf(graph, frame), [graph, frame]);

  useLayoutEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      camera.current = null;
      setSize({ width, height });
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  // Phones have no side panel to make room for.
  const right = size.width < PHONE ? inset.left : inset.right;
  const roomX = Math.max(1, size.width - inset.left - right);
  const roomY = Math.max(1, size.height - inset.top - inset.bottom);
  const place = focus ? concept.places[focus] : null;
  const fit = Math.min(
    MAX_FIT,
    roomX / concept.size.width,
    roomY / concept.size.height,
  );
  const scale = place
    ? Math.min(MAX_FOCUS, roomX / place.width, roomY / place.height)
    : Math.max(MIN_SCALE, fit);
  // Small screens start at the right-hand side, where this system breaks.
  const hidden = place ? 0 : Math.max(0, concept.size.width * scale - roomX);
  const wanted: Camera = {
    scale,
    x: place
      ? inset.left + roomX / 2 - place.x * scale
      : inset.left +
        (roomX - concept.size.width * scale) / 2 +
        Math.min(hidden / 2, pan - hidden / 2),
    y:
      inset.top +
      roomY / 2 -
      (place ? place.y : concept.size.height / 2) * scale,
  };

  const paint = useEffectEvent((delta: number, clock: number) => {
    if (!size.width || !size.height) return false;
    view.current ??= structuredClone(target);
    let busy = glide(view.current, target, delta, clock);
    const now = (camera.current ??= { ...wanted });
    const share = 1 - Math.exp(-delta * 8);
    for (const key of ["x", "y", "scale"] as const) {
      const gap = wanted[key] - now[key];
      const close = key === "scale" ? 0.001 : 0.3;
      if (Math.abs(gap) < close) now[key] = wanted[key];
      else {
        now[key] += gap * share;
        busy = true;
      }
    }
    seconds.current += clock;

    const ctx = prepare(canvas.current, size.width, size.height, 1);
    if (!ctx || !layer.current) return busy;
    ctx.save();
    ctx.translate(now.x, now.y);
    ctx.scale(now.scale, now.scale);
    concept.draw(ctx, view.current, seconds.current);
    ctx.restore();

    layer.current.style.transform = `translate(${now.x}px, ${now.y}px) scale(${now.scale})`;
    layer.current.style.opacity = "1";
    for (const [id, element] of labels.current) {
      const [x, y] = concept.labelAt(id, view.current);
      element.style.transform = `translate(${x}px, ${y}px) translateX(-50%)`;
    }
    return busy;
  });

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let id = 0;
    let last = 0;
    let visible = true;
    const tick = (now: number) => {
      const delta = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      const busy = paint(still ? 10 : delta, moving && !still ? delta : 0);
      const again = visible && ((moving && !still) || busy);
      id = again ? requestAnimationFrame(tick) : 0;
    };
    wake.current = () => {
      if (id || !visible) return;
      last = 0;
      id = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake.current();
    });
    observer.observe(element);
    wake.current();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(id);
      wake.current = () => {};
    };
  }, [moving]);

  // No dependencies: any render can bring a new frame, size or camera.
  useEffect(() => wake.current());

  return (
    <div
      ref={box}
      onPointerMove={(event) => {
        if (!hidden || !event.buttons) return;
        const { movementX } = event;
        setPan((past) => Math.min(hidden, Math.max(0, past + movementX)));
      }}
      className="absolute inset-0 touch-pan-y overflow-hidden">
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />
      <div
        ref={layer}
        className="absolute top-0 left-0 origin-top-left opacity-0">
        {sceneNodes.map((node) => {
          const now = frame?.nodes[node.id];
          const status = statusOf(now);
          const rate = `${formatRateCompact(now?.offered ?? 0)}/s`;
          const spot = concept.places[node.id];
          return (
            <div key={node.id} hidden={only && focus !== node.id}>
              {onSelect && (
                <button
                  type="button"
                  aria-pressed={focus === node.id}
                  aria-label={`${node.label}: ${rate}${status.text ? `, ${status.text}` : ""}`}
                  onClick={() => onSelect(node.id)}
                  className="absolute -translate-1/2 cursor-pointer rounded-2xl"
                  style={{
                    left: spot.x,
                    top: spot.y,
                    width: spot.width,
                    height: spot.height,
                  }}
                />
              )}
              {concept.logoAt && (
                <Icon
                  icon={node.icon}
                  className="pointer-events-none absolute size-7 -translate-1/2"
                  style={{
                    left: concept.logoAt[node.id][0],
                    top: concept.logoAt[node.id][1],
                  }}
                />
              )}
              <div
                ref={(element) => {
                  if (element) labels.current.set(node.id, element);
                  return () => void labels.current.delete(node.id);
                }}
                className="stage-label">
                <div className="flex items-center justify-center gap-1.5 text-[13.5px] leading-5 font-semibold">
                  {!concept.logoAt && (
                    <Icon icon={node.icon} className="size-3.5" />
                  )}
                  {node.label}
                </div>
                <div
                  className="text-[12.5px] leading-4.5"
                  style={{
                    color: status.tone
                      ? `var(--${status.tone})`
                      : "var(--muted-foreground)",
                    fontWeight: status.tone ? 600 : 400,
                  }}>
                  {status.text || rate}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
