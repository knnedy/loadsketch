"use client";

import { useRef, useState, type PointerEvent, type ReactNode } from "react";

const FLICK = 0.2;
const CLOSE = 72;
const GROW = 30;

// Beside the canvas on a wide window. On a narrow one it comes up from the
// bottom, and its handle makes it taller or sends it away.
export function Sheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const from = useRef<{ y: number; at: number; height: number } | null>(null);
  const moved = useRef(false);
  const [tall, setTall] = useState(false);

  const start = (event: PointerEvent) => {
    if (from.current || !box.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    from.current = { y: event.clientY, at: event.timeStamp, height: box.current.offsetHeight };
    moved.current = false;
  };
  const follow = (event: PointerEvent) => {
    if (!from.current || !box.current) return;
    const by = event.clientY - from.current.y;
    if (Math.abs(by) > 5) moved.current = true;
    if (!moved.current) return;
    const { style } = box.current;
    style.transition = "none";
    style.transform = by > 0 ? `translateY(${by}px)` : "";
    style.maxHeight = by < 0 ? `min(${from.current.height - by}px, var(--sheet-tall))` : "";
  };
  const settle = (event: PointerEvent, cancelled = false) => {
    const began = from.current;
    from.current = null;
    if (!began || !box.current) return;
    const { style } = box.current;
    style.transition = "";
    style.transform = "";
    style.maxHeight = "";
    if (cancelled || !moved.current) return;
    const by = event.clientY - began.y;
    const flicked = by > GROW && by / (event.timeStamp - began.at) > FLICK;
    if (by < -GROW) setTall(true);
    else if (tall && by > GROW && by < began.height / 2) setTall(false);
    else if (by > CLOSE || flicked) onClose();
  };

  return (
    <aside
      ref={box}
      aria-label={label}
      data-tall={tall || undefined}
      className="side-panel panel flex min-h-0 flex-col">
      <button
        type="button"
        aria-label={tall ? "Make it shorter" : "Make it taller"}
        aria-expanded={tall}
        onPointerDown={start}
        onPointerMove={follow}
        onPointerUp={settle}
        onPointerCancel={(event) => settle(event, true)}
        onClick={() => !moved.current && setTall(!tall)}
        className="absolute inset-x-14 top-0 z-10 hidden h-7 touch-none place-items-center max-lg:grid">
        <span className="h-1 w-9 rounded-full bg-(--line)" />
      </button>
      {children}
    </aside>
  );
}
