// How the whole diagram is shown: never larger than life, with room for the bar
// at the bottom and the headline of a run, so nothing moves when one starts.
export const FIT = {
  minZoom: 0.24,
  maxZoom: 1,
  padding: { x: "5%", top: "76px", bottom: "96px" },
} as const;

type Space = `${number}px` | `${number}%`;
export type Padding = Partial<Record<"x" | "top" | "bottom" | "left" | "right", Space>>;

// The same with a suggestion above the bar.
export const LINE = 148;
// One more row above it.
export const ROW = 41;

// Below this not even a simple card can be read, so the diagram isn't shrunk to fit.
export const READABLE = 0.5;
// Large enough to read a card, for windows too narrow to show a whole design.
export const READING = 0.64;
// The bar at the bottom.
export const BAR = 88;
const EDGE = 20;
// The headline of a run, and the buttons above a card below it.
const HEAD = 112;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Starts at the left, where traffic comes in, and centres the rest from top to
// bottom. A design taller than the window starts beside its first component.
export function startView(whole: Box, first: Box, pane: { width: number; height: number }) {
  const zoom = READING;
  const room = pane.height - BAR;
  const wide = whole.width * zoom;
  const tall = whole.height * zoom;
  const left = wide <= pane.width - EDGE * 2 ? (pane.width - wide) / 2 : EDGE;
  const middle = (room - first.height * zoom) / 2 - (first.y - whole.y) * zoom;
  const top =
    tall <= room - HEAD - EDGE
      ? Math.max(HEAD, (room - tall) / 2)
      : Math.max(room - EDGE - tall, Math.min(HEAD, middle));
  return { x: left - whole.x * zoom, y: top - whole.y * zoom, zoom };
}
