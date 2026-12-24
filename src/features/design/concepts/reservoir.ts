import { sceneEdges, sceneNodes } from "../scene";
import {
  clamp,
  ink,
  mix,
  noise,
  type Concept,
  type NodeView,
  type Point,
  type Rgb,
  type View,
} from "./view";

type Ctx = CanvasRenderingContext2D;

const WATER: Rgb = [28, 70, 255];
const AMBER: Rgb = [255, 157, 0];
const SPILL: Rgb = [255, 84, 28];
const GLASS: Rgb = [38, 58, 92];
const WHITE: Rgb = [255, 255, 255];

// The first part of every glass is load. Glass above it is the waiting line.
const LOAD = 108;
const LINE = 86;
const BULB = 60;

// Middle and floor of each vessel. Water runs left to right and gently down.
const spots: Record<string, Point> = {
  client: [84, 238],
  cdn: [306, 306],
  lb: [536, 366],
  "api-1": [784, 262],
  "api-2": [784, 548],
  redis: [1022, 356],
  db: [1254, 500],
};

const widthOf = (node: NodeView) =>
  node.kind === "traffic"
    ? BULB * 2
    : 88 + 30 * Math.max(0, Math.log10(Math.max(1, node.capacity) / 300));
const roomOf = (node: NodeView) => (node.buffer >= 1 ? LINE : 0);
const topOf = (id: string, node: NodeView) =>
  node.kind === "traffic"
    ? spots[id][1] - BULB * 2
    : spots[id][1] - LOAD - roomOf(node);

const inflows = new Map(
  sceneNodes.map((node) => [
    node.id,
    sceneEdges.filter((edge) => edge.target === node.id).map((edge) => edge.id),
  ]),
);

function spoutOf(edgeId: string, target: string, view: View): Point {
  const node = view.nodes[target];
  const all = inflows.get(target)!;
  const side = all.length > 1 ? all.indexOf(edgeId) * 0.44 - 0.22 : -0.2;
  return [spots[target][0] + widthOf(node) * side, topOf(target, node) - 16];
}

function pipeOf(edge: (typeof sceneEdges)[number], view: View) {
  const source = view.nodes[edge.source];
  const [x, floor] = spots[edge.source];
  const [toX, toY] = spoutOf(edge.id, edge.target, view);
  const outX = x + widthOf(source) / 2 - (source.kind === "traffic" ? 9 : 3);
  const outY = floor - (source.kind === "traffic" ? 34 : 18);
  const path = new Path2D();
  const bend = 26;
  path.moveTo(outX, outY);
  path.bezierCurveTo(
    outX + 64,
    outY,
    toX - bend - 78,
    toY - bend,
    toX - bend,
    toY - bend,
  );
  path.quadraticCurveTo(toX, toY - bend, toX, toY);
  return path;
}

const TUBE = 17;

function drawPipe(ctx: Ctx, path: Path2D, level: number, phase: number) {
  const width = 2.5 + level * (TUBE - 6);
  ctx.lineCap = "butt";
  ctx.strokeStyle = ink(GLASS, 0.2);
  ctx.lineWidth = TUBE;
  ctx.stroke(path);
  ctx.strokeStyle = "#f4f6f8";
  ctx.lineWidth = TUBE - 2.5;
  ctx.stroke(path);
  if (level > 0.02) {
    ctx.strokeStyle = ink(WATER);
    ctx.lineWidth = width;
    ctx.stroke(path);
    // Lighter streaks carried along by the current.
    ctx.lineCap = "round";
    ctx.strokeStyle = ink([150, 178, 255], 0.85);
    ctx.lineWidth = Math.max(1, width * 0.24);
    ctx.setLineDash([16, 34, 5, 27]);
    ctx.lineDashOffset = -phase * 95;
    ctx.stroke(path);
    ctx.setLineDash([]);
  }
  ctx.lineCap = "butt";
  ctx.strokeStyle = ink(WHITE, 0.5);
  ctx.lineWidth = 2;
  ctx.save();
  ctx.translate(-1.5, -TUBE / 2 + 4);
  ctx.stroke(path);
  ctx.restore();
}

function glassOf(node: NodeView, x: number, floor: number, top: number) {
  const half = widthOf(node) / 2;
  const path = new Path2D();
  if (node.kind === "traffic") {
    path.arc(x, floor - BULB, BULB, 0, Math.PI * 2);
    return path;
  }
  const narrow = node.kind === "balancer" ? half * 0.34 : 0;
  const round = node.kind === "cache" ? half * 0.86 : 22;
  path.moveTo(x - half - 4, top);
  path.quadraticCurveTo(x - half, top + 1, x - half, top + 9);
  if (narrow) path.lineTo(x - half, floor - 64);
  path.lineTo(x - half + narrow, floor - round);
  path.quadraticCurveTo(x - half + narrow, floor, x - half + narrow + round, floor);
  path.lineTo(x + half - narrow - round, floor);
  path.quadraticCurveTo(x + half - narrow, floor, x + half - narrow, floor - round);
  if (narrow) path.lineTo(x + half, floor - 64);
  path.lineTo(x + half, top + 9);
  path.quadraticCurveTo(x + half, top + 1, x + half + 4, top);
  return path;
}

// Height of the water at `x`: slow swell, plus a dip where a pipe pours in.
function surface(
  node: NodeView,
  x: number,
  base: number,
  t: number,
  pours: number[],
  back: boolean,
) {
  const strength = 1.2 + node.level * 3.4;
  const shift = back ? 2.1 : 0;
  let y =
    base +
    Math.sin(x * 0.045 + t * 2.1 + shift) * strength +
    Math.sin(x * 0.095 - t * 3.3 + shift * 2) * strength * 0.45;
  for (const pour of pours) {
    const gap = Math.abs(x - pour);
    y += Math.exp(-gap / 11) * 4 * Math.cos(gap * 0.32 - t * 12);
  }
  return y;
}

function drawVessel(ctx: Ctx, id: string, view: View, t: number) {
  const node = view.nodes[id];
  const [x, floor] = spots[id];
  const top = topOf(id, node);
  const half = widthOf(node) / 2;
  // Colour is what happens to a request: blue is served, amber has to wait.
  const line = floor - LOAD + 7;
  const queued = clamp(node.waiting * 40) * clamp(node.buffer);
  const crowded = node.warm * (1 - queued);
  const surfaceColor = mix(WATER, AMBER, Math.max(queued, crowded * 0.9));
  const glass = glassOf(node, x, floor, top);
  const source = node.kind === "traffic";

  // Light through the water colours the ground below it.
  const depth = source
    ? BULB * 1.25
    : node.load * (LOAD - 7) + node.waiting * (roomOf(node) - 2);
  const spill = ctx.createRadialGradient(0, 0, 4, 0, 0, half * 1.35);
  spill.addColorStop(0, ink(WATER, 0.1 + 0.22 * clamp(depth / LOAD)));
  spill.addColorStop(1, ink(WATER, 0));
  ctx.save();
  ctx.translate(x + 8, floor + 5);
  ctx.scale(1, 0.2);
  ctx.fillStyle = spill;
  ctx.fillRect(-half * 1.4, -half * 1.4, half * 2.8, half * 2.8);
  ctx.restore();

  ctx.fillStyle = ink(WHITE, 0.62);
  ctx.fill(glass);

  const base = floor - depth;
  const pours = inflows.get(id)!.map((edge) => spoutOf(edge, id, view)[0]);
  ctx.save();
  ctx.clip(glass);

  if (node.level > 0.01 || depth > 2) {
    for (const back of [true, false]) {
      ctx.beginPath();
      ctx.moveTo(x - half - 6, floor + 2);
      for (let px = x - half - 6; px <= x + half + 6; px += 4) {
        ctx.lineTo(px, surface(node, px, base, t, pours, back) - (back ? 4 : 0));
      }
      ctx.lineTo(x + half + 6, floor + 2);
      ctx.closePath();
      if (back) ctx.fillStyle = ink(mix(surfaceColor, WHITE, 0.45), 0.8);
      else {
        const body = ctx.createLinearGradient(0, base, 0, floor);
        const at = (y: number) => clamp((y - base) / Math.max(1, floor - base));
        const band = queued > 0.01 ? line : base + 5;
        body.addColorStop(0, ink(surfaceColor));
        body.addColorStop(at(band - 3), ink(mix(surfaceColor, SPILL, queued * 0.25)));
        body.addColorStop(at(band + 15), ink(WATER));
        body.addColorStop(1, ink(mix(WATER, [10, 14, 60], 0.34)));
        ctx.fillStyle = body;
      }
      ctx.fill();
      if (!back) {
        ctx.strokeStyle = ink(WHITE, 0.55);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      if (back) {
        // Falling water goes between the two waves, so it lands in the glass.
        inflows.get(id)!.forEach((edge, i) => {
          const flow = view.edges[edge];
          if (flow.level < 0.02) return;
          const [px, py] = spoutOf(edge, id, view);
          drawPour(ctx, px, py, base + 10, flow.level, t + i);
        });
      }
    }
    drawBubbles(ctx, node, x, half, floor, base, t);
  }
  ctx.restore();

  // Marks on the glass: quarters of capacity, and full.
  if (!source) {
    for (let i = 1; i <= 4; i++) {
      const y = floor - (LOAD * i) / 4;
      if (i === 4 && !roomOf(node)) break;
      ctx.strokeStyle = ink(GLASS, i === 4 ? 0.65 : 0.3);
      ctx.lineWidth = i === 4 ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.moveTo(x + half - (i === 4 ? 22 : 11), y);
      ctx.lineTo(x + half - 2, y);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = ink(GLASS, 0.42);
  ctx.lineWidth = 2.4;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke(glass);

  // One tall reflection makes it read as glass.
  ctx.strokeStyle = ink(WHITE, 0.62);
  ctx.lineWidth = 5;
  ctx.beginPath();
  if (source) ctx.arc(x, floor - BULB, BULB - 10, Math.PI * 1.02, Math.PI * 1.32);
  else {
    ctx.moveTo(x - half + 10, top + 18);
    ctx.lineTo(x - half + 10, floor - (node.kind === "workers" ? 26 : 62));
  }
  ctx.stroke();

  if (node.hot > 0.02) drawSpill(ctx, node, x, half, top, floor, t);
}

function drawPour(
  ctx: Ctx,
  x: number,
  from: number,
  to: number,
  level: number,
  t: number,
) {
  const width = 2.5 + level * (TUBE - 7);
  if (to <= from) return;
  ctx.fillStyle = ink(WATER);
  ctx.beginPath();
  ctx.moveTo(x - width / 2, from);
  ctx.lineTo(x + width / 2, from);
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    const y = from + ((to - from) * i) / steps;
    const taper = 1 - 0.28 * (i / steps);
    ctx.lineTo(x + (width / 2) * taper + Math.sin(y * 0.16 - t * 14) * 0.8, y);
  }
  for (let i = steps; i >= 1; i--) {
    const y = from + ((to - from) * i) / steps;
    const taper = 1 - 0.28 * (i / steps);
    ctx.lineTo(x - (width / 2) * taper + Math.sin(y * 0.16 - t * 14 + 1) * 0.8, y);
  }
  ctx.closePath();
  ctx.fill();
}

// In a cache, answered requests leave upward. Elsewhere bubbles are just work.
function drawBubbles(
  ctx: Ctx,
  node: NodeView,
  x: number,
  half: number,
  floor: number,
  base: number,
  t: number,
) {
  const answers = node.kind === "cache";
  const count = answers ? 26 : 9;
  for (let i = 0; i < count; i++) {
    const wanted = answers ? node.hit * (0.35 + node.level) : node.load * 0.9;
    if (noise(i + 5) > wanted) continue;
    const life = (t * (0.32 + noise(i) * 0.3) + noise(i + 20)) % 1;
    const rise = answers ? floor - base + 34 : floor - base - 4;
    const y = floor - 6 - life * rise;
    const px =
      x + (noise(i + 40) - 0.5) * half * 1.5 + Math.sin(t * 3 + i) * 2.5;
    const radius = answers ? 2.2 + noise(i + 60) * 3 : 1.4 + noise(i + 60) * 1.8;
    const above = y < base;
    ctx.globalAlpha = above ? clamp((y - (base - 34)) / 30) : 0.75;
    ctx.strokeStyle = above ? ink(WATER, 0.8) : ink(WHITE, 0.95);
    ctx.fillStyle = above ? ink(WATER, 0.16) : ink(WHITE, 0.3);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(px, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawSpill(
  ctx: Ctx,
  node: NodeView,
  x: number,
  half: number,
  top: number,
  floor: number,
  t: number,
) {
  const strength = node.hot * (0.35 + 0.65 * Math.sqrt(node.loss));
  const ground = floor + 3;
  // The lost water spreads out on the ground around the glass.
  const spread = half + 22 + strength * 40;
  ctx.fillStyle = ink(SPILL, 0.9);
  ctx.globalAlpha = node.hot;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + side * half, ground, spread - half, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ink([255, 214, 190], 0.9);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 2; i++) {
      const life = (t * 0.9 + i / 2) % 1;
      ctx.globalAlpha = node.hot * (1 - life);
      ctx.beginPath();
      ctx.ellipse(
        x + side * (half + 7),
        ground,
        3 + life * (spread - half - 8),
        0.8 + life * 4,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
    ctx.globalAlpha = node.hot;

    // A clear sheet of water runs down each side.
    const wall = x + side * (half + 1);
    const width = 5 + strength * 6;
    const sheet = new Path2D();
    sheet.moveTo(x + side * (half - 15), top + 6);
    sheet.quadraticCurveTo(wall + side * 2, top - 9, wall + side * width, top + 11);
    const steps = 14;
    const drop = ground - top - 11;
    for (let i = 1; i <= steps; i++) {
      const y = top + 11 + (drop * i) / steps;
      const sway = Math.sin(y * 0.07 - t * 8) * 1.3;
      sheet.lineTo(wall + side * (width * (1 - 0.3 * (i / steps)) + sway), y);
    }
    sheet.lineTo(wall, ground);
    sheet.lineTo(wall, top + 11);
    sheet.closePath();
    const fall = ctx.createLinearGradient(0, top, 0, ground);
    fall.addColorStop(0, ink(mix(AMBER, SPILL, 0.45)));
    fall.addColorStop(0.35, ink(SPILL, 0.92));
    fall.addColorStop(1, ink(SPILL, 0.8));
    ctx.fillStyle = fall;
    ctx.fill(sheet);
    ctx.save();
    ctx.clip(sheet);
    ctx.strokeStyle = "rgba(255,236,214,0.75)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([14, 26, 6, 18]);
    ctx.lineDashOffset = -t * 170;
    ctx.beginPath();
    ctx.moveTo(wall + side * width * 0.45, top - 4);
    ctx.lineTo(wall + side * width * 0.4, ground);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = ink(SPILL, 0.9);

    // Small splashes where it lands.
    for (let i = 0; i < 5; i++) {
      const life = (t * 1.7 + noise(i + side * 3)) % 1;
      const px = wall + side * (width + life * (8 + noise(i + 7) * 20));
      const py = ground - 4 * life * (1 - life) * (10 + noise(i + 2) * 14);
      ctx.globalAlpha = node.hot * (1 - life);
      ctx.beginPath();
      ctx.arc(px, py, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = node.hot;
  }
  ctx.globalAlpha = 1;
}

export const reservoir: Concept = {
  id: "reservoir",
  name: "Reservoir",
  idea: "Traffic is water. Every component is a glass that can only empty so fast.",
  legend: [
    ["Blue", "being served"],
    ["Amber, above the mark", "waiting"],
    ["Over the rim", "lost"],
  ],
  strengths:
    "One picture explains load, waiting and loss without a word. Everyone already knows how a glass overflows.",
  weakness:
    "It hides how many requests run at once, and tall glasses take more room on a large canvas.",
  size: { width: 1340, height: 630 },
  places: Object.fromEntries(
    Object.entries(spots).map(([id, [x, floor]]) => {
      const tall = id === "db" ? LINE : 0;
      return [
        id,
        { x, y: floor - (LOAD + tall) / 2, width: 150, height: LOAD + tall + 30 },
      ];
    }),
  ),
  labelAt: (id) => [spots[id][0], spots[id][1] + 16],
  draw(ctx, view, seconds) {
    for (const edge of sceneEdges) {
      const flow = view.edges[edge.id];
      drawPipe(ctx, pipeOf(edge, view), flow.level, flow.phase);
      const [x, y] = spoutOf(edge.id, edge.target, view);
      // The last drop of the pour, between the spout and the rim.
      if (flow.level > 0.02) drawPour(ctx, x, y - 1, y + 18, flow.level, seconds);
    }
    for (const { id } of sceneNodes) drawVessel(ctx, id, view, seconds);
  },
};
