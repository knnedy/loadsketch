// Draws what a component is doing inside. Every shape is a value from the
// engine: lit slots are busy workers, dots are requests waiting.
export type MachineKind =
  | "traffic"
  | "cache"
  | "balancer"
  | "workers"
  | "queue"
  | "external";

export interface Reading {
  load: number;
  offered: number;
  losing: boolean;
  waiting: number;
  buffer: number;
  slots: number;
  hitRatio: number;
  lanes: number;
  history: number[];
}

export const REST: Reading = {
  load: 0,
  offered: 0,
  losing: false,
  waiting: 0,
  buffer: 0,
  slots: 12,
  hitRatio: 0,
  lanes: 2,
  history: [],
};

type Rgb = [number, number, number];
const COOL: Rgb = [214, 229, 255];
const WARM: Rgb = [255, 178, 77];
const HOT: Rgb = [255, 86, 72];

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const rgba = ([r, g, b]: Rgb, alpha: number) =>
  `rgba(${r | 0},${g | 0},${b | 0},${alpha})`;

// Amber arrives at 85%, the same point where the text says "Nearly full".
export function heatOf(load: number, losing: boolean): Rgb {
  if (losing) return HOT;
  return mix(COOL, WARM, Math.min(1, Math.max(0, (load - 0.8) / 0.05)));
}

// A steady pseudo-random number per cell, so lights keep their own rhythm.
function noise(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

type Ctx = CanvasRenderingContext2D;

function cell(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  radius = Math.min(w, h) * 0.28,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

// The largest square grid of `count` cells that fits the space.
function gridFor(count: number, width: number, height: number, gap: number) {
  let best = { rows: 1, columns: count, size: 0 };
  for (let rows = 1; rows <= count; rows++) {
    const columns = Math.ceil(count / rows);
    const size = Math.min(
      (width - gap * (columns - 1)) / columns,
      (height - gap * (rows - 1)) / rows,
    );
    if (size > best.size) best = { rows, columns, size };
  }
  return best;
}

function drawWorkers(ctx: Ctx, w: number, h: number, r: Reading, t: number) {
  const heat = heatOf(r.load, r.losing);
  const hasLine = r.buffer > 0;
  const lineWidth = hasLine ? w * 0.52 : 0;

  if (hasLine) {
    const pitch = 7;
    const columns = Math.floor((lineWidth - 6) / pitch);
    const rows = Math.floor(h / pitch);
    const total = columns * rows;
    const share = Math.min(1, r.waiting / r.buffer);
    const filled =
      r.waiting >= 1 ? Math.max(1, Math.round(share * total)) : 0;
    const top = (h - (rows * pitch - 3)) / 2;
    for (let i = 0; i < total; i++) {
      const column = Math.floor(i / rows);
      const x = lineWidth - 10 - column * pitch;
      const y = top + (i % rows) * pitch;
      const lit = i < filled;
      const drift = lit ? 0.75 + 0.25 * Math.sin(t * 5 - column * 0.7) : 1;
      cell(ctx, x, y, 4, 4, lit ? rgba(heat, drift) : rgba(COOL, 0.09), 2);
    }
  }

  if (hasLine) cell(ctx, lineWidth, h * 0.12, 1.5, h * 0.76, rgba(COOL, 0.1), 1);

  const shown = Math.min(r.slots, 45);
  const gap = shown > 24 ? 3 : 4;
  const { rows, columns, size: fit } = gridFor(
    shown,
    w - lineWidth - (hasLine ? 20 : 0),
    h,
    gap,
  );
  const size = Math.min(fit, h * 0.62, 42);
  const x0 = lineWidth + (w - lineWidth - (columns * (size + gap) - gap)) / 2;
  const y0 = (h - (rows * (size + gap) - gap)) / 2;
  const busy = r.load * shown;
  // Fill in a scattered order, so load looks shared between the workers.
  const order = Array.from({ length: shown }, (_, i) => i).sort(
    (a, b) => noise(a + 3) - noise(b + 3),
  );
  order.forEach((position, rank) => {
    const x = x0 + (position % columns) * (size + gap);
    const y = y0 + Math.floor(position / columns) * (size + gap);
    cell(ctx, x, y, size, size, rgba(COOL, 0.08));
    const share = Math.min(1, Math.max(0, busy - rank));
    if (share <= 0) return;
    const work = (t * (0.7 + noise(rank) * 0.6) + noise(rank * 7)) % 1;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, size * 0.28);
    ctx.clip();
    ctx.fillStyle = rgba(heat, 0.38 * share);
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = rgba(heat, 0.95 * share);
    ctx.fillRect(x, y + size * (1 - work), size, size * work);
    ctx.restore();
  });
}

function drawCache(ctx: Ctx, w: number, h: number, r: Reading, t: number) {
  const heat = heatOf(r.load, r.losing);
  const pitch = 9;
  const split = 9;
  const columns = Math.floor((w + 3) / pitch);
  const rows = Math.floor((h - split - 3) / pitch);
  const left = (w - (columns * pitch - 3)) / 2;
  const active = r.offered > 0 ? 0.14 + 0.55 * r.load : 0;
  for (let i = 0; i < columns * rows; i++) {
    const beat = t * (0.5 + noise(i) * 1.2) + noise(i * 3) * 9;
    const chosen = noise(i * 13 + Math.floor(beat) * 7) < active;
    const fade = 1 - (beat % 1);
    const x = left + (i % columns) * pitch;
    const y = Math.floor(i / columns) * pitch;
    cell(ctx, x, y, 6, 6, rgba(COOL, 0.08), 1.8);
    if (chosen) cell(ctx, x, y, 6, 6, rgba(heat, 0.15 + 0.8 * fade), 1.8);
  }
  // Answered here on the left, passed on to the next component on the right.
  const hit = (w - 3) * r.hitRatio;
  cell(ctx, 0, h - 4, hit, 4, rgba(heat, r.offered > 0 ? 0.9 : 0.2), 2);
  cell(ctx, hit + 3, h - 4, w - 3 - hit, 4, rgba(COOL, 0.16), 2);
}

function drawBalancer(ctx: Ctx, w: number, h: number, r: Reading, t: number) {
  const heat = heatOf(r.load, r.losing);
  const lanes = Math.max(1, Math.min(5, r.lanes));
  const y = h / 2;
  const point = (lane: number, at: number) => {
    const end = lanes === 1 ? y : 7 + (lane * (h - 14)) / (lanes - 1);
    const u = 1 - at;
    const b0 = u * u * u;
    const b1 = 3 * u * u * at;
    const b2 = 3 * u * at * at;
    const b3 = at * at * at;
    const x0 = 34;
    const x3 = w - 8;
    const mid = (x0 + x3) / 2;
    return [
      b0 * x0 + b1 * mid + b2 * mid + b3 * x3,
      b0 * y + b1 * y + b2 * end + b3 * end,
    ];
  };
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = rgba(COOL, 0.16);
  for (let lane = 0; lane < lanes; lane++) {
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const [px, py] = point(lane, i / 24);
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.stroke();
    const [ex, ey] = point(lane, 1);
    cell(ctx, ex - 3, ey - 3, 7, 7, rgba(COOL, 0.22), 2);
  }
  cell(ctx, 0, y - 1, 34, 2, rgba(COOL, 0.16), 1);
  if (r.offered <= 0) return;
  // One request at a time, dealt to each lane in turn.
  const every = 0.24;
  const travel = 0.95;
  const newest = Math.floor(t / every);
  for (let k = newest; k > newest - Math.ceil((travel * 1.4) / every); k--) {
    const age = (t - k * every) / travel;
    const lane = ((k % lanes) + lanes) % lanes;
    if (age < 0.25) {
      cell(ctx, (age / 0.25) * 34 - 3, y - 3, 6, 6, rgba(heat, 0.95), 3);
    } else if (age < 1.25) {
      const [px, py] = point(lane, age - 0.25);
      cell(ctx, px - 3, py - 3, 6, 6, rgba(heat, 0.95), 3);
    }
  }
}

function drawTraffic(ctx: Ctx, w: number, h: number, r: Reading) {
  const pitch = 7;
  const count = Math.floor((w + 3) / pitch);
  const values = r.history.slice(-count);
  const peak = Math.max(1, ...r.history) * 1.1;
  for (let i = 0; i < count; i++) {
    const value = values[values.length - count + i];
    const height = value ? Math.max(4, (value / peak) * h) : 4;
    const alpha = value ? 0.3 + 0.65 * (i / count) : 0.09;
    cell(ctx, i * pitch, h - height, 4, height, rgba(COOL, alpha), 2);
  }
}

function drawQueue(ctx: Ctx, w: number, h: number, r: Reading, t: number) {
  const full = r.buffer > 0 ? Math.min(1, r.waiting / r.buffer) : 0;
  const heat = heatOf(full, r.losing);
  const lanes = 3;
  const gap = 6;
  const laneHeight = (h - gap * (lanes - 1)) / lanes;
  const pitch = 13;
  const count = Math.ceil(w / pitch) + 1;
  for (let lane = 0; lane < lanes; lane++) {
    const y = lane * (laneHeight + gap);
    cell(ctx, 0, y, w, laneHeight, rgba(COOL, 0.06), 4);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, y, w, laneHeight, 4);
    ctx.clip();
    const move = r.offered > 0 ? (t * 26 + lane * 5) % pitch : 0;
    const level = Math.max(r.offered > 0 ? 0.12 : 0, full - 0.05 * lane);
    for (let i = 0; i < count; i++) {
      const x = w - 11 - i * pitch + move;
      if (i >= level * count) continue;
      cell(ctx, x, y + 3, 10, laneHeight - 6, rgba(heat, 0.9 - i * 0.02), 2.5);
    }
    ctx.restore();
  }
}

function drawExternal(ctx: Ctx, w: number, h: number, r: Reading, t: number) {
  const x = w / 2;
  const y = h / 2;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    const at = r.offered > 0 ? (t * 0.35 + i / 4) % 1 : i / 4;
    ctx.strokeStyle = rgba(COOL, r.offered > 0 ? 0.6 * (1 - at) : 0.1);
    ctx.beginPath();
    ctx.ellipse(x, y, 10 + at * w * 0.42, 6 + at * h * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  cell(ctx, x - 5, y - 5, 10, 10, rgba(COOL, r.offered > 0 ? 0.95 : 0.3), 3);
}

export function drawMachine(
  ctx: Ctx,
  kind: MachineKind,
  width: number,
  height: number,
  reading: Reading,
  time: number,
) {
  switch (kind) {
    case "traffic":
      return drawTraffic(ctx, width, height, reading);
    case "cache":
      return drawCache(ctx, width, height, reading, time);
    case "balancer":
      return drawBalancer(ctx, width, height, reading, time);
    case "queue":
      return drawQueue(ctx, width, height, reading, time);
    case "external":
      return drawExternal(ctx, width, height, reading, time);
    case "workers":
      return drawWorkers(ctx, width, height, reading, time);
  }
}
