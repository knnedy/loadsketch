import { sceneEdges, sceneNodes } from "../scene";
import {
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

// World units: 1 is half the distance between neighbours. x goes down-right,
// y goes down-left and z goes up.
const UNIT = 112;
const ORIGIN: Point = [UNIT * 4.95, 78];
const at = (x: number, y: number, z = 0): Point => [
  ORIGIN[0] + (x - y) * UNIT,
  ORIGIN[1] + (x + y) * UNIT * 0.5 - z * UNIT,
];

const MAT: Rgb = [22, 92, 74];
const PAPER: Rgb = [252, 252, 248];
const BUSY: Rgb = [20, 104, 84];
const IDLE: Rgb = [198, 210, 203];
const AMBER: Rgb = [255, 163, 26];
const RED: Rgb = [240, 58, 40];
const SHADE: Rgb = [4, 36, 28];

const spots: Record<string, Point> = {
  client: [0, 4],
  cdn: [2, 4],
  lb: [2, 2],
  "api-1": [2, 0],
  "api-2": [4, 2],
  redis: [4, 0],
  db: [6, 0],
};

const heatOf = (node: NodeView) =>
  mix(mix(BUSY, AMBER, node.warm), RED, node.hot);

const FLOOR = 0.145;
const TOWER = 0.31;
const DRUM = 0.36;
const rowsOf = (node: NodeView) =>
  Math.max(2, Math.ceil(Math.min(48, node.slots) / 6));

function heightOf(id: string, node: NodeView) {
  if (node.kind === "traffic") return 0.42;
  if (node.kind === "balancer") return 0.12;
  if (node.kind === "cache") return 0.3;
  if (id === "db") return 0.72;
  return rowsOf(node) * FLOOR + 0.12;
}

function polygon(ctx: Ctx, points: Point[], fill: string) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

const TOP = ink(PAPER);
const LEFT = "#dfe5df";
const RIGHT = "#b7c4bb";

function box(
  ctx: Ctx,
  [x0, y0, x1, y1]: [number, number, number, number],
  z0: number,
  z1: number,
  [top, left, right] = [TOP, LEFT, RIGHT],
) {
  polygon(ctx, [at(x0, y1, z0), at(x1, y1, z0), at(x1, y1, z1), at(x0, y1, z1)], left);
  polygon(ctx, [at(x1, y0, z0), at(x1, y1, z0), at(x1, y1, z1), at(x1, y0, z1)], right);
  polygon(ctx, [at(x0, y0, z1), at(x1, y0, z1), at(x1, y1, z1), at(x0, y1, z1)], top);
}

const circle = (x: number, y: number, r: number, z = 0) =>
  Array.from({ length: 40 }, (_, i) =>
    at(
      x + Math.cos((i / 40) * Math.PI * 2) * r,
      y + Math.sin((i / 40) * Math.PI * 2) * r,
      z,
    ),
  );

function drum(ctx: Ctx, x: number, y: number, r: number, z0: number, z1: number) {
  const [cx, low] = at(x, y, z0);
  const high = at(x, y, z1)[1];
  const rx = r * UNIT * Math.SQRT2;
  const ry = rx / 2;
  const side = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
  side.addColorStop(0, "#d3dbd4");
  side.addColorStop(0.3, "#eef1ec");
  side.addColorStop(1, "#a5b4aa");
  ctx.fillStyle = side;
  ctx.beginPath();
  ctx.ellipse(cx, low, rx, ry, 0, 0, Math.PI);
  ctx.lineTo(cx - rx, high);
  ctx.ellipse(cx, high, rx, ry, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = TOP;
  ctx.beginPath();
  ctx.ellipse(cx, high, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

// The outline around a footprint and the same footprint moved by the light.
function shadow(ctx: Ctx, base: Point[], height: number) {
  const [dx, dy] = [height * UNIT * 0.72, height * UNIT * 0.2];
  const points = [...base, ...base.map(([x, y]): Point => [x + dx, y + dy])].sort(
    (a, b) => a[0] - b[0] || a[1] - b[1],
  );
  const turn = (o: Point, a: Point, b: Point) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Point[]) => {
    const hull: Point[] = [];
    for (const point of list) {
      while (hull.length > 1 && turn(hull.at(-2)!, hull.at(-1)!, point) <= 0) {
        hull.pop();
      }
      hull.push(point);
    }
    return hull.slice(0, -1);
  };
  polygon(ctx, [...half(points), ...half(points.reverse())], ink(SHADE, 0.36));
}

const square = (x: number, y: number, r: number): Point[] => [
  at(x - r, y - r),
  at(x + r, y - r),
  at(x + r, y + r),
  at(x - r, y + r),
];

const EDGE = { x0: -1.35, y0: -1.7, x1: 7.45, y1: 5.45 };

// A cutting mat, the way real scale models are built.
function drawMat(ctx: Ctx) {
  const { x0, y0, x1, y1 } = EDGE;
  const corners = [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  const under = corners.map(([x, y]): Point => [x + 5, y + 12]);
  polygon(ctx, under, "rgba(20,40,34,0.2)");
  polygon(ctx, corners.map(([x, y]): Point => [x, y + 5]), "#0c4335");
  polygon(ctx, corners, ink(MAT));
  const line = (from: Point, to: Point, alpha: number) => {
    ctx.strokeStyle = `rgba(222,255,238,${alpha})`;
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.lineTo(...to);
    ctx.stroke();
  };
  ctx.lineWidth = 1;
  const inner = 0.25;
  const [ax, ay, bx, by] = [x0 + inner, y0 + inner, x1 - inner, y1 - inner];
  for (let i = 0; ax + i * 0.25 <= bx + 0.001; i++) {
    const x = ax + i * 0.25;
    line(at(x, ay), at(x, by), i % 4 ? 0.055 : 0.17);
    line(at(x, by), at(x, by + (i % 4 ? 0.05 : 0.1)), 0.4);
  }
  for (let i = 0; ay + i * 0.25 <= by + 0.001; i++) {
    const y = ay + i * 0.25;
    line(at(ax, y), at(bx, y), i % 4 ? 0.055 : 0.17);
    line(at(bx, y), at(bx + (i % 4 ? 0.05 : 0.1), y), 0.4);
  }
}

interface Road {
  from: Point;
  // One of the two ground directions a road can take from here.
  dir: Point;
  length: number;
}
const HALF = 0.4;
const roads = new Map<string, Road>(
  sceneEdges.map(({ id, source, target }) => {
    const [ax, ay] = spots[source];
    const [bx, by] = spots[target];
    const far = Math.abs(bx - ax) + Math.abs(by - ay);
    const dir: Point = [Math.sign(bx - ax), Math.sign(by - ay)];
    return [
      id,
      {
        from: [ax + dir[0] * HALF, ay + dir[1] * HALF],
        dir,
        length: far - HALF * 2,
      },
    ];
  }),
);

function drawRoads(ctx: Ctx) {
  for (const { from, dir, length } of roads.values()) {
    const start: Point = [from[0] - dir[0] * 0.25, from[1] - dir[1] * 0.25];
    const end: Point = [
      from[0] + dir[0] * (length + 0.25),
      from[1] + dir[1] * (length + 0.25),
    ];
    const [nx, ny] = [dir[1] * 0.17, dir[0] * 0.17];
    polygon(
      ctx,
      [
        at(start[0] + nx, start[1] + ny),
        at(end[0] + nx, end[1] + ny),
        at(end[0] - nx, end[1] - ny),
        at(start[0] - nx, start[1] - ny),
      ],
      "#0f4538",
    );
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([9, 9]);
    ctx.beginPath();
    ctx.moveTo(...at(...start));
    ctx.lineTo(...at(...end));
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

const tints = (color: Rgb): [string, string, string] => [
  ink(color),
  ink(mix(color, SHADE, 0.12)),
  ink(mix(color, SHADE, 0.32)),
];
const GLASS = "#2b4a42";
const WHITE_CAR = tints(PAPER);
const AMBER_CAR = tints(AMBER);
const RED_CAR = tints(RED);

function car(
  ctx: Ctx,
  x: number,
  y: number,
  alongX: boolean,
  colors: [string, string, string],
  size = 1,
  forward = 1,
) {
  const long = 0.066 * size;
  const wide = 0.038 * size;
  const [a, b] = alongX ? [long, wide] : [wide, long];
  const high = 0.055 * size;
  box(ctx, [x - a, y - b, x + a, y + b], 0.012, high, colors);
  // The cabin sits toward the back, so cars have a front.
  const back = -0.018 * size * forward;
  const [cx, cy] = alongX ? [x + back, y] : [x, y + back];
  const [ca, cb] = alongX ? [a * 0.5, b * 0.8] : [a * 0.8, b * 0.5];
  box(ctx, [cx - ca, cy - cb, cx + ca, cy + cb], high, high + 0.036 * size, [
    colors[0],
    GLASS,
    GLASS,
  ]);
}

interface Piece {
  depth: number;
  draw: () => void;
}

const LANES = 14;

function trafficOn(ctx: Ctx, id: string, view: View): Piece[] {
  const road = roads.get(id)!;
  const flow = view.edges[id];
  const alongX = road.dir[0] !== 0;
  const pieces: Piece[] = [];
  for (let i = 0; i < LANES; i++) {
    const present = clamp((flow.level * 1.2 - noise(i * 3 + 1)) * 10);
    if (!present) continue;
    const lane = i % 2 ? 0.075 : -0.075;
    const speed = i % 2 ? 0.78 : 0.94;
    const progress =
      (flow.phase * (speed / road.length) + Math.floor(i / 2) / (LANES / 2)) % 1;
    const gone = progress * road.length;
    const x = road.from[0] + road.dir[0] * gone + (alongX ? 0 : lane);
    const y = road.from[1] + road.dir[1] * gone + (alongX ? lane : 0);
    pieces.push({
      depth: x + y,
      draw: () => {
        ctx.globalAlpha = present;
        car(ctx, x, y, alongX, WHITE_CAR, 1.12, road.dir[0] + road.dir[1]);
        ctx.globalAlpha = 1;
      },
    });
  }
  return pieces;
}

const YARD = { columns: 8, rows: 6, x: -1.5, y: 0.36, stepX: 0.12, stepY: 0.175 };

function drawYard(ctx: Ctx, x: number, y: number) {
  const { columns, rows, stepX, stepY } = YARD;
  const [x0, y0] = [x + YARD.x, y + YARD.y];
  const [x1, y1] = [x0 + columns * stepX, y0 + rows * stepY];
  polygon(
    ctx,
    [
      at(x0 - 0.04, y0 - 0.2),
      at(x1 + 0.04, y0 - 0.2),
      at(x1 + 0.04, y1 + 0.03),
      at(x0 - 0.04, y1 + 0.03),
    ],
    "#0f4538",
  );
  ctx.strokeStyle = "rgba(255,255,255,0.3)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= columns; i++) {
    for (let j = 0; j < rows; j++) {
      ctx.beginPath();
      ctx.moveTo(...at(x0 + i * stepX, y0 + j * stepY + 0.02));
      ctx.lineTo(...at(x0 + i * stepX, y0 + (j + 1) * stepY - 0.02));
      ctx.stroke();
    }
  }
}

function parked(ctx: Ctx, node: NodeView, x: number, y: number, t: number): Piece[] {
  const { columns, rows, stepX, stepY } = YARD;
  const count = node.waiting * columns * rows;
  const pieces: Piece[] = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / columns);
    const px = x + YARD.x + (columns - 0.5 - (i % columns)) * stepX;
    const py = y + YARD.y + (row + 0.5) * stepY;
    const arrive = clamp(count - i);
    const idle = 1 + 0.03 * Math.sin(t * 16 + i * 2);
    pieces.push({
      depth: px + py,
      draw: () => {
        ctx.globalAlpha = arrive;
        car(ctx, px, py, false, AMBER_CAR, idle, -1);
        ctx.globalAlpha = 1;
      },
    });
  }
  return pieces;
}

// Requests with no room turn off the road and leave the mat.
function turnedAway(
  ctx: Ctx,
  id: string,
  node: NodeView,
  x: number,
  y: number,
  t: number,
): Piece[] {
  if (node.hot < 0.05) return [];
  const road = roads.get(sceneEdges.find((edge) => edge.target === id)!.id)!;
  const alongX = road.dir[0] !== 0;
  const start: Point = alongX
    ? [x - 0.43, y + 0.3]
    : [x - 0.22, y + 0.5];
  return Array.from({ length: 5 }, (_, i) => {
    const life = (t * 0.42 + i / 5) % 1;
    const gone = life * 1.5;
    const px = alongX ? start[0] : start[0] - gone;
    const py = alongX ? start[1] + gone : start[1];
    return {
      depth: px + py,
      draw: () => {
        ctx.globalAlpha =
          node.hot * clamp(life * 8) * clamp((1 - life) * 3.2);
        car(ctx, px, py, !alongX, RED_CAR, 1.12, alongX ? 1 : -1);
        ctx.globalAlpha = 1;
      },
    };
  });
}

// Windows on the two visible walls. A lit window is one request being served.
function windows(ctx: Ctx, node: NodeView, x: number, y: number, t: number) {
  const shown = Math.min(48, Math.round(node.slots));
  const rows = rowsOf(node);
  const busy = node.load * shown;
  const lit = heatOf(node);
  const step = (TOWER * 2 - 0.08) / 3;
  for (let i = 0; i < rows * 6; i++) {
    if (i >= shown) break;
    const column = i % 6;
    const z = 0.1 + Math.floor(i / 6) * FLOOR;
    const on =
      clamp(busy - scatter(shown)[i]) * (0.86 + 0.14 * Math.sin(t * 5 + i * 4));
    const from = -TOWER + 0.065 + (column % 3) * step;
    const to = from + step - 0.05;
    const corner =
      column < 3
        ? (u: number, v: number) => at(x + u, y + TOWER, v)
        : (u: number, v: number) => at(x + TOWER, y - u, v);
    const color = mix(IDLE, lit, on);
    polygon(
      ctx,
      [corner(from, z), corner(to, z), corner(to, z + 0.09), corner(from, z + 0.09)],
      ink(column < 3 ? color : mix(color, SHADE, 0.16)),
    );
  }
}

function drawTower(ctx: Ctx, node: NodeView, x: number, y: number, t: number) {
  const height = rowsOf(node) * FLOOR + 0.12;
  box(ctx, [x - TOWER, y - TOWER, x + TOWER, y + TOWER], 0, height);
  windows(ctx, node, x, y, t);
  box(ctx, [x - 0.17, y - 0.2, x + 0.05, y - 0.02], height, height + 0.09);
}

function drawDatabase(ctx: Ctx, node: NodeView, x: number, y: number) {
  const color = heatOf(node);
  const shown = Math.min(36, Math.round(node.slots));
  const perDisc = Math.max(1, Math.ceil(shown / 3));
  const busy = node.load * shown;
  for (let disc = 0; disc < 3; disc++) {
    const z = disc * 0.24;
    drum(ctx, x, y, DRUM, z, z + 0.215);
    const [cx, cy] = at(x, y, z + 0.1);
    const rx = DRUM * UNIT * Math.SQRT2;
    const first = disc * perDisc;
    const here = Math.min(perDisc, shown - first);
    for (let i = 0; i < here; i++) {
      const slot = first + i;
      const done = (node.phase * (0.35 + noise(slot) * 0.2) + noise(slot + 9)) % 1;
      const arc = (Math.PI * 0.74) / here;
      const from = Math.PI * 0.13 + i * arc + 0.05;
      const to = from + arc - 0.1;
      const on = clamp(busy - slot);
      ctx.lineCap = "butt";
      ctx.lineWidth = 9;
      ctx.strokeStyle = ink(mix(IDLE, color, on * 0.35));
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, rx / 2, 0, from, to);
      ctx.stroke();
      if (on < 0.05) continue;
      ctx.strokeStyle = ink(color, on);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, rx / 2, 0, to - (to - from) * done, to);
      ctx.stroke();
    }
  }
}

const CELLS = 7;

// The roof is the shelf: a cell lights up when a request is answered here.
function drawCache(ctx: Ctx, node: NodeView, x: number, y: number, t: number) {
  const r = 0.37;
  const height = 0.3;
  box(ctx, [x - r, y - r, x + r, y + r], 0, height);
  const color = heatOf(node);
  const step = (r * 2 - 0.08) / CELLS;
  for (let i = 0; i < CELLS * CELLS; i++) {
    const cx = x - r + 0.04 + (i % CELLS) * step;
    const cy = y - r + 0.04 + Math.floor(i / CELLS) * step;
    const turn = t * (0.8 + noise(i) * 0.7) + noise(i + 50);
    const picked =
      noise(i * 3 + Math.floor(turn) * 7) < node.hit * (0.12 + node.level * 0.62);
    const glow = picked ? (1 - (turn % 1)) ** 1.3 : 0;
    const lift = glow * 0.07;
    const gap = step - 0.022;
    const tone = mix(IDLE, color, glow);
    if (lift > 0.004) {
      box(ctx, [cx, cy, cx + gap, cy + gap], height, height + lift, tints(tone));
    } else {
      polygon(
        ctx,
        [
          at(cx, cy, height),
          at(cx + gap, cy, height),
          at(cx + gap, cy + gap, height),
          at(cx, cy + gap, height),
        ],
        ink(mix(PAPER, IDLE, 0.7)),
      );
    }
  }
}

// A turntable that points each request at the next road.
function drawBalancer(ctx: Ctx, id: string, node: NodeView, x: number, y: number) {
  drum(ctx, x, y, 0.36, 0, 0.12);
  polygon(ctx, circle(x, y, 0.28, 0.12), "#dde4de");
  const exits = sceneEdges.filter((edge) => edge.source === id);
  const turn = node.phase * 0.95;
  const angleTo = (n: number) => {
    const [dx, dy] = roads.get(exits[n % exits.length].id)!.dir;
    return Math.atan2(dy, dx);
  };
  const now = Math.floor(turn);
  const ease = clamp(((turn % 1) - 0.62) / 0.38);
  const smooth = ease * ease * (3 - 2 * ease);
  const from = angleTo(now);
  const angle = from + (angleTo(now + 1) - from) * smooth;
  const place = (along: number, across: number, z: number) =>
    at(
      x + Math.cos(angle) * along - Math.sin(angle) * across,
      y + Math.sin(angle) * along + Math.cos(angle) * across,
      z,
    );
  const arrow = (z: number) => [
    place(-0.2, -0.055, z),
    place(0.06, -0.055, z),
    place(0.06, -0.13, z),
    place(0.25, 0, z),
    place(0.06, 0.13, z),
    place(0.06, 0.055, z),
    place(-0.2, 0.055, z),
  ];
  polygon(ctx, arrow(0.12), ink(SHADE, 0.3));
  polygon(ctx, arrow(0.16), ink(heatOf(node)));
}

const HOUSES: [number, number, number][] = [
  [-0.3, -0.3, 0.85],
  [0.12, -0.26, 1.05],
  [-0.32, 0.12, 1],
  [0.1, 0.14, 0.9],
];

function drawHouses(ctx: Ctx, node: NodeView, x: number, y: number, t: number) {
  HOUSES.forEach(([dx, dy, size], i) => {
    const [w, d, h] = [0.24 * size, 0.28 * size, 0.2 * size];
    const [x0, y0, x1, y1] = [x + dx, y + dy, x + dx + w, y + dy + d];
    const ridge = h + 0.15 * size;
    box(ctx, [x0, y0, x1, y1], 0, h);
    const middle = x0 + w / 2;
    polygon(ctx, [at(x0, y1, h), at(x1, y1, h), at(middle, y1, ridge)], LEFT);
    polygon(
      ctx,
      [at(x0, y0, h), at(x0, y1, h), at(middle, y1, ridge), at(middle, y0, ridge)],
      TOP,
    );
    polygon(
      ctx,
      [at(x1, y0, h), at(x1, y1, h), at(middle, y1, ridge), at(middle, y0, ridge)],
      "#c9d3cc",
    );
    const on = clamp(node.level * 2.2 - i * 0.28) * (0.8 + 0.2 * Math.sin(t * 4 + i));
    const door = middle - 0.035;
    polygon(
      ctx,
      [at(door, y1, 0), at(door + 0.07, y1, 0), at(door + 0.07, y1, 0.13), at(door, y1, 0.13)],
      ink(mix(IDLE, BUSY, on)),
    );
  });
}

function drawBeacon(ctx: Ctx, x: number, y: number, z: number, hot: number, t: number) {
  if (hot < 0.02) return;
  const [cx, cy] = at(x, y, z + 0.09);
  const pulse = 0.55 + 0.45 * Math.sin(t * 6);
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 34);
  glow.addColorStop(0, ink([255, 90, 66], 0.75 * hot * pulse));
  glow.addColorStop(1, ink([255, 90, 66], 0));
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 34, cy - 34, 68, 68);
  ctx.fillStyle = ink(RED, hot);
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fill();
}

const baseOf = (kind: NodeView["kind"], x: number, y: number) => {
  if (kind === "balancer") return circle(x, y, 0.36);
  if (kind === "cache") return square(x, y, 0.37);
  return kind === "traffic" ? square(x, y, 0.28) : square(x, y, TOWER);
};

const LABEL_GAP = 72;

export const model: Concept = {
  id: "model",
  name: "Scale model",
  idea: "Your system as a small town on a cutting mat. Requests drive in, get served, or find no place to park.",
  legend: [
    ["Filled windows", "requests being served"],
    ["Parking", "waiting"],
    ["Red cars", "turned away"],
  ],
  strengths:
    "The most memorable. You recognise each component by its shape, and more capacity literally makes a taller building.",
  weakness:
    "Fixed angles make free placement harder, and tall buildings can hide what is behind them.",
  size: { width: 1370, height: 560 },
  places: Object.fromEntries(
    Object.entries(spots).map(([id, [wx, wy]]) => {
      const [x, y] = id === "db" ? at(wx - 0.45, wy + 0.25, 0.42) : at(wx, wy, 0.35);
      return [
        id,
        { x, y, width: id === "db" ? 330 : 190,
          height: id === "db" ? 250 : 210 },
      ];
    }),
  ),
  labelAt: (id, view) => {
    const [x, y] = spots[id];
    const [sx, sy] = at(x, y, heightOf(id, view.nodes[id]));
    return [sx, sy - LABEL_GAP - 18];
  },
  draw(ctx, view, seconds) {
    drawMat(ctx);
    drawRoads(ctx);
    for (const { id } of sceneNodes) {
      const node = view.nodes[id];
      const [x, y] = spots[id];
      if (node.warm > 0.02) {
        const [cx, cy] = at(x, y);
        const glow = ctx.createRadialGradient(0, 0, 20, 0, 0, 170);
        const color = mix(AMBER, [255, 76, 50], node.hot);
        glow.addColorStop(0, ink(color, 0.6 * node.warm));
        glow.addColorStop(1, ink(color, 0));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.5);
        ctx.fillStyle = glow;
        ctx.fillRect(-170, -170, 340, 340);
        ctx.restore();
      }
      if (node.buffer >= 1) drawYard(ctx, x, y);
      const base =
        id === "db" ? circle(x, y, DRUM) : baseOf(node.kind, x, y);
      shadow(ctx, base, heightOf(id, node));
    }

    const pieces = sceneEdges.flatMap((edge) => trafficOn(ctx, edge.id, view));
    for (const { id } of sceneNodes) {
      const node = view.nodes[id];
      const [x, y] = spots[id];
      if (node.buffer >= 1) pieces.push(...parked(ctx, node, x, y, seconds));
      if (node.kind !== "traffic") {
        pieces.push(...turnedAway(ctx, id, node, x, y, seconds));
      }
      pieces.push({
        depth: x + y,
        draw: () => {
          if (node.kind === "traffic") drawHouses(ctx, node, x, y, seconds);
          else if (node.kind === "cache") drawCache(ctx, node, x, y, seconds);
          else if (node.kind === "balancer") drawBalancer(ctx, id, node, x, y);
          else if (id === "db") drawDatabase(ctx, node, x, y);
          else drawTower(ctx, node, x, y, seconds);
          drawBeacon(ctx, x, y, heightOf(id, node), node.hot, seconds);
        },
      });
    }
    pieces.sort((a, b) => a.depth - b.depth);
    for (const piece of pieces) piece.draw();

    // A thin pole ties each name to its building.
    for (const { id } of sceneNodes) {
      const [x, y] = spots[id];
      const [sx, sy] = at(x, y, heightOf(id, view.nodes[id]) + 0.02);
      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy - (view.nodes[id].hot > 0.5 ? 16 : 2));
      ctx.lineTo(sx, sy - LABEL_GAP + 22);
      ctx.stroke();
    }
  },
};
