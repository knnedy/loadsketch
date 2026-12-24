"use client";

import { useEffect, useEffectEvent, useRef } from "react";

const reducedMotion = "(prefers-reduced-motion: reduce)";

// Calls `draw` with a clock in seconds: up to `fps` times a second while moving
// and on screen, otherwise only when something it shows has changed.
export function useAnimation(
  draw: (seconds: number) => void,
  target: React.RefObject<HTMLElement | null>,
  moving: boolean,
  fps = 60,
) {
  const clock = useRef(20);
  const running = useRef(false);
  const onFrame = useEffectEvent(draw);

  useEffect(() => {
    const element = target.current;
    if (!moving || !element || matchMedia(reducedMotion).matches) return;
    let id = 0;
    let last = 0;
    const tick = (now: number) => {
      id = requestAnimationFrame(tick);
      // Half a frame of slack, so a 60 Hz screen does not skip every other one.
      if (now - last < 1000 / fps - 8) return;
      clock.current += Math.min(0.05, (now - last) / 1000);
      last = now;
      onFrame(clock.current);
    };
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(id);
      running.current = entry.isIntersecting;
      if (entry.isIntersecting) id = requestAnimationFrame(tick);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(id);
      running.current = false;
    };
  }, [moving, target, fps]);

  // No dependencies: every render may carry a new reading to show.
  useEffect(() => {
    if (running.current) return;
    const id = requestAnimationFrame(() => onFrame(clock.current));
    return () => cancelAnimationFrame(id);
  });

  useEffect(() => {
    const redraw = () => onFrame(clock.current);
    addEventListener("resize", redraw);
    return () => removeEventListener("resize", redraw);
  }, []);
}

// Sizes a canvas for the display and returns a context in CSS pixels.
export function prepare(
  canvas: HTMLCanvasElement | null,
  width: number,
  height: number,
  zoom = 1,
) {
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return null;
  const ratio = Math.min(3, devicePixelRatio * Math.max(1, zoom));
  const w = Math.round(width * ratio);
  const h = Math.round(height * ratio);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return ctx;
}
