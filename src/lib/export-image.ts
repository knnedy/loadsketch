import { toPng } from "html-to-image";
import type { Rect } from "@xyflow/react";

const PADDING = 48;
// Browsers refuse a canvas much larger than this.
const MAX_SIDE = 8000;
const SCALE = 2;

// Captures everything inside `bounds` as a PNG data URL, whatever part of the
// diagram is on screen.
export async function renderCanvasToPng(bounds: Rect): Promise<string> {
  const viewport = document.querySelector<HTMLElement>(".react-flow__viewport");
  const canvas = viewport?.closest(".react-flow");
  if (!viewport || !canvas) throw new Error("Canvas viewport not found");

  const width = bounds.width + PADDING * 2;
  const height = bounds.height + PADDING * 2;
  const scale = Math.min(SCALE, MAX_SIDE / Math.max(width, height));
  const size = {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
  const x = (PADDING - bounds.x) * scale;
  const y = (PADDING - bounds.y) * scale;

  return toPng(viewport, {
    ...size,
    pixelRatio: 1,
    backgroundColor: getComputedStyle(canvas).backgroundColor,
    style: {
      width: `${size.width}px`,
      height: `${size.height}px`,
      transform: `translate(${x}px, ${y}px) scale(${scale})`,
    },
  });
}
