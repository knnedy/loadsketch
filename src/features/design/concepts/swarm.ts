import { sceneEdges, sceneNodes } from "../scene";
import {
  bezier,
  clamp,
  ink,
  mix,
  noise,
  scatter,
  type Concept,
  type NodeView,
  type Point,
  type Rgb,
  type View,
} from "./view";

type Ctx = CanvasRenderingContext2D;

const PEARL: Rgb = [196, 224, 255];
const GOLD: Rgb = [255, 184, 77];
const ROSE: Rgb = [255, 62, 92];
const GOLDEN_ANGLE = 2.399963;
const HALO_DOTS = 440;
const CORE = 27;

const spots: Record<string, Point> = {
  client: [92, 300],
  cdn: [322, 300],
  lb: [545, 300],
  "api-1": [775, 128],
  "api-2": [775, 472],
  redis: [1000, 160],
  db: [1172, 408],
};

// A bigger ring works on more requests at once.
const ringOf = (node: NodeView) =>
  node.kind === "traffic" ? 40 : 40 + Math.min(22, Math.sqrt(node.slots) * 3.2);
const haloOf = (node: NodeView, i: number) =>
  Math.sqrt((ringOf(node) + 15) ** 2 + i * 34);
const reachOf = (node: NodeView) =>
  node.waiting > 0.002
    ? haloOf(node, node.waiting * HALO_DOTS)
    : ringOf(node) + 8;

// Soft dots are drawn once and stamped, which is far cheaper than gradients.
const STAMP = 24;
const stamps = new Map<Rgb, HTMLCanvasElement>();
function stampOf(color: Rgb) {
  const known = stamps.get(color);
  if (known) return known;
  const stamp = document.createElement("canvas");
  stamp.width = stamp.height = STAMP;
  const ctx = stamp.getContext("2d")!;
  const light = ctx.createRadialGradient(12, 12, 0, 12, 12, 12);
  light.addColorStop(0, "#fff");
  light.addColorStop(0.16, ink(mix(color, [255, 255, 255], 0.55)));
  light.addColorStop(0.3, ink(color, 0.6));
  light.addColorStop(0.55, ink(color, 0.13));
  light.addColorStop(1, ink(color, 0));
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, STAMP, STAMP);
  stamps.set(color, stamp);
  return stamp;
}

function dot(ctx: Ctx, color: Rgb, x: number, y: number, r: number, alpha: number) {
  if (alpha <= 0.01) return;
  ctx.globalAlpha = Math.min(1, alpha);
  const size = r * 5.4;
  ctx.drawImage(stampOf(color), x - size / 2, y - size / 2, size, size);
}

type Curve = [Point, Point, Point, Point];
function curveOf(source: string, target: string, view: View): Curve {
  const [ax, ay] = spots[source];
  const [bx, by] = spots[target];
  const angle = Math.atan2(by - ay, bx - ax);
  const out = ringOf(view.nodes[source]) + 6;
  const into = ringOf(view.nodes[target]) + 6;
  const reach = Math.hypot(bx - ax, by - ay) * 0.42;
  // Paths leave sideways and arrive facing the middle of the next ring.
  const lean = angle * 0.35;
  const face = angle * 0.7;
  return [
    [ax + Math.cos(lean) * out, ay + Math.sin(lean) * out],
    [ax + Math.cos(lean) * (out + reach), ay + Math.sin(lean) * (out + reach)],
    [bx - Math.cos(face) * (into + reach), by - Math.sin(face) * (into + reach)],
    [bx - Math.cos(face) * into, by - Math.sin(face) * into],
  ];
}

const STREAM = 110;

function drawStream(ctx: Ctx, curve: Curve, view: View["edges"][string]) {
  const length = Math.hypot(curve[3][0] - curve[0][0], curve[3][1] - curve[0][1]);
  const speed = 105 / Math.max(90, length);
  for (let i = 0; i < STREAM; i++) {
    const present = clamp((view.level * 1.15 - noise(i)) * 12);
    if (!present) continue;
    const progress = (view.phase * speed + i * 0.618034) % 1;
    const [x, y] = bezier(curve, progress);
    const [nx, ny] = bezier(curve, Math.min(1, progress + 0.01));
    const size = Math.hypot(nx - x, ny - y) || 1;
    // They fan out between components and gather again to dock.
    const lane = noise(i + 200) - 0.5 + 0.22 * Math.sin(progress * 7 + i);
    const spread =
      lane * (7 + view.level * 21) * Math.sqrt(Math.sin(Math.PI * progress));
    const refused = noise(i + 400) < view.refused;
    const color = refused && progress > 0.7 ? ROSE : PEARL;
    dot(
      ctx,
      color,
      x - ((ny - y) / size) * spread,
      y + ((nx - x) / size) * spread,
      1.15 + noise(i + 500) * 0.85,
      present * clamp(progress * 9) * clamp((1 - progress) * 14) * 0.95,
    );
  }
}

function drawRing(ctx: Ctx, node: NodeView, x: number, y: number) {
  const radius = ringOf(node);
  const color = mix(mix(PEARL, GOLD, node.warm), ROSE, node.hot);
  const shown = Math.max(1, Math.min(48, Math.round(node.slots)));
  const gap = shown > 1 ? Math.min(0.09, 1.6 / shown) : 0.3;
  const turn = node.phase * 0.22;
  const busy = node.load * shown;
  ctx.lineCap = "round";
  for (let i = 0; i < shown; i++) {
    const from = turn + (i / shown) * Math.PI * 2 + gap;
    const to = turn + ((i + 1) / shown) * Math.PI * 2 - gap;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 6;
    ctx.strokeStyle = ink(PEARL, 0.1);
    ctx.beginPath();
    ctx.arc(x, y, radius, from, to);
    ctx.stroke();
    const lit = clamp(busy - scatter(shown)[i]);
    if (lit < 0.03) continue;
    const done = (node.phase * (0.5 + noise(i) * 0.4) + noise(i + 9)) % 1;
    ctx.strokeStyle = ink(color, 0.34 * lit);
    ctx.stroke();
    ctx.strokeStyle = ink(color, lit);
    ctx.beginPath();
    ctx.arc(x, y, radius, from, from + (to - from) * done);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawHalo(ctx: Ctx, node: NodeView, x: number, y: number, t: number) {
  const count = node.waiting * HALO_DOTS;
  // The line moves inward as requests are served, and new ones join outside.
  const served = node.phase * 9;
  const first = Math.ceil(served);
  for (let id = first; id - served < count; id++) {
    const i = id - served;
    const radius = haloOf(node, i) + Math.sin(t * 2 - i * 0.03) * 1.8;
    const angle = id * GOLDEN_ANGLE + t * 0.1;
    const edge = i / HALO_DOTS;
    const color = node.hot > 0.5 && edge > 0.74 + noise(id) * 0.2 ? ROSE : GOLD;
    dot(
      ctx,
      color,
      x + Math.cos(angle) * radius,
      y + Math.sin(angle) * radius,
      1.75,
      clamp((count - i) / 6) * clamp(i / 5 + 0.2) * (1 - edge * 0.35),
    );
  }
  if (node.hot < 0.02) return;
  // Requests with no room left are thrown off the rim.
  const rim = reachOf(node);
  const thrown = 16 + Math.round(node.loss * 34);
  for (let i = 0; i < thrown; i++) {
    const turn = t * (0.55 + noise(i) * 0.35) + noise(i + 70);
    const life = turn % 1;
    const angle = noise(i + Math.floor(turn) * 13) * Math.PI * 2;
    const far = rim + 6 + (1 - (1 - life) ** 2.4) * 74;
    const px = x + Math.cos(angle + life * 0.35) * far;
    const py = y + Math.sin(angle + life * 0.35) * far;
    dot(ctx, ROSE, px, py, 2.1 * (1 - life * 0.4), node.hot * (1 - life) ** 1.2);
  }
}

// The share a cache answers itself, and each answer leaving at once.
function drawAnswers(ctx: Ctx, node: NodeView, x: number, y: number, t: number) {
  const radius = ringOf(node) + 9;
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = ink(PEARL, 0.7);
  ctx.beginPath();
  ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * node.hit);
  ctx.stroke();
  for (let i = 0; i < 34; i++) {
    if (noise(i + 30) > node.level * node.hit * 1.7) continue;
    const turn = t * (0.7 + noise(i) * 0.5) + noise(i + 11);
    const life = turn % 1;
    const share = noise(i * 7 + Math.floor(turn)) * node.hit;
    const angle = -Math.PI / 2 + share * Math.PI * 2;
    const far = radius + 2 + (1 - (1 - life) ** 2) * 26;
    dot(
      ctx,
      PEARL,
      x + Math.cos(angle) * far,
      y + Math.sin(angle) * far,
      1.7,
      (1 - life) ** 1.4,
    );
  }
}

function drawCrowd(ctx: Ctx, node: NodeView, x: number, y: number, t: number) {
  const count = 150;
  for (let i = 0; i < count; i++) {
    const radius = Math.sqrt(CORE ** 2 + i * 11.5);
    const angle = i * GOLDEN_ANGLE + t * 0.08;
    const wave = 0.5 + 0.5 * Math.sin(radius * 0.2 - t * (1.5 + node.level * 5));
    const active = clamp((node.level * 1.25 - noise(i)) * 8);
    dot(
      ctx,
      PEARL,
      x + Math.cos(angle) * radius,
      y + Math.sin(angle) * radius,
      1.25 + wave * 0.7,
      0.14 + active * (0.25 + wave * 0.6),
    );
  }
}

export const swarm: Concept = {
  id: "swarm",
  name: "Swarm",
  idea: "No boxes. Every light is a group of requests looking for a free place in the next ring.",
  legend: [
    ["Ring", "places to work"],
    ["Halo", "waiting"],
    ["Thrown off", "lost"],
  ],
  strengths:
    "The problem grows. A struggling component becomes the largest thing on screen, readable even zoomed far out.",
  weakness:
    "The most abstract of the three. New users need the key once, and halos need free space around them.",
  size: { width: 1340, height: 600 },
  places: Object.fromEntries(
    Object.entries(spots).map(([id, [x, y]]) => [
      id,
      {
        x,
        // Room for a full halo, with its name below.
        y: id === "db" ? y + 14 : y + 16,
        width: id === "db" ? 300 : 170,
        height: id === "db" ? 340 : 200,
      },
    ]),
  ),
  logoAt: spots,
  labelAt: (id, view) => {
    const node = view.nodes[id];
    const crowd = node.kind === "traffic" ? 12 : 0;
    return [spots[id][0], spots[id][1] + reachOf(node) + 14 + crowd];
  },
  draw(ctx, view, seconds) {
    ctx.globalCompositeOperation = "source-over";
    for (const { id } of sceneNodes) {
      const node = view.nodes[id];
      if (node.warm < 0.02) continue;
      const [x, y] = spots[id];
      const reach = reachOf(node) * 2.1;
      const glow = ctx.createRadialGradient(x, y, 20, x, y, reach);
      const color = mix(GOLD, ROSE, node.hot);
      glow.addColorStop(0, ink(color, 0.2 * node.warm));
      glow.addColorStop(0.5, ink(color, 0.06 * node.warm));
      glow.addColorStop(1, ink(color, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(x - reach, y - reach, reach * 2, reach * 2);
    }
    ctx.globalCompositeOperation = "lighter";
    for (const edge of sceneEdges) {
      drawStream(ctx, curveOf(edge.source, edge.target, view), view.edges[edge.id]);
    }
    for (const { id } of sceneNodes) {
      const node = view.nodes[id];
      const [x, y] = spots[id];
      if (node.kind === "traffic") {
        drawCrowd(ctx, node, x, y, seconds);
        continue;
      }
      drawHalo(ctx, node, x, y, seconds);
      if (node.kind === "cache") drawAnswers(ctx, node, x, y, seconds);
      drawRing(ctx, node, x, y);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  },
};
