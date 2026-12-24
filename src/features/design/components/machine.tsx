"use client";

import { useRef } from "react";
import { drawMachine, type MachineKind, type Reading } from "../machines";
import { prepare, useAnimation } from "./use-animation";

const PAD = 10;

// The screen on a component. Decorative: the same facts are written as text.
export function Machine({
  kind,
  reading,
  width,
  height,
  moving,
}: {
  kind: MachineKind;
  reading: Reading;
  width: number;
  height: number;
  moving: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useAnimation((seconds) => {
    const room = ref.current?.clientWidth || width;
    const ctx = prepare(ref.current, room, height, 1.25);
    if (!ctx) return;
    ctx.translate(PAD, PAD);
    drawMachine(
      ctx,
      kind,
      room - PAD * 2,
      height - PAD * 2,
      reading,
      seconds,
    );
  }, ref, moving, 30);

  return (
    <span
      aria-hidden
      className="screen block w-full overflow-hidden rounded-lg"
      style={{ maxWidth: width, height }}>
      <canvas ref={ref} className="size-full" />
    </span>
  );
}
