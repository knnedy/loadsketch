import "./diagram-preview.css";
import type {
  PreviewEdge,
  PreviewNode,
  ProjectPreview,
} from "@/lib/topology/preview";
import { CARD } from "@/lib/topology/kinds";
import { Logo, LogoAt } from "./logo";
import { Tile } from "./tile";

// The dots of the canvas, for anything a diagram is drawn on.
export const dots =
  "bg-(--canvas) bg-[radial-gradient(color-mix(in_oklch,var(--dot)_55%,transparent)_0.75px,transparent_0.75px)] bg-size-[16px_16px]";

const MIN_WIDTH = 720;
const MIN_HEIGHT = 450;
// With more than this, a logo would be a speck, so only the cards are drawn.
const MOST_LOGOS = 60;
// A wider diagram is drawn too small for its names to be read.
const WIDEST_NAMED = 2100;

// Lines turn corners the way they do on the canvas.
function route({ x1, y1, x2, y2, axis }: PreviewEdge) {
  const across = axis === "x";
  const [a1, b1, a2, b2] = across ? [x1, y1, x2, y2] : [y1, x1, y2, x2];
  const at = (a: number, b: number) => (across ? `${a} ${b}` : `${b} ${a}`);
  if (Math.abs(b2 - b1) < 1) return `M${at(a1, b1)}L${at(a2, b2)}`;
  const mid = (a1 + a2) / 2;
  const turn = Math.min(14, Math.abs(b2 - b1) / 2, Math.abs(a2 - a1) / 2);
  const da = Math.sign(a2 - a1) * turn;
  const db = Math.sign(b2 - b1) * turn;
  return `M${at(a1, b1)}L${at(mid - da, b1)}Q${at(mid, b1)} ${at(mid, b1 + db)}L${at(mid, b2 - db)}Q${at(mid, b2)} ${at(mid + da, b2)}L${at(a2, b2)}`;
}

// Names beside the logo, or under it and larger where there is less room.
type Names = "beside" | "under";

function Area({ area, names }: { area: PreviewNode; names?: Names }) {
  const { x, y, width, height, color, name } = area;
  return (
    <>
      <rect
        {...{ x, y, width, height }}
        rx={18}
        vectorEffect="non-scaling-stroke"
        style={{
          fill: `color-mix(in oklch, ${color} 9%, transparent)`,
          stroke: `color-mix(in oklch, ${color} 38%, transparent)`,
        }}
      />
      {names && (
        <text
          x={x + 20}
          y={y + 29}
          className={`fill-foreground font-semibold max-lg:hidden ${names === "under" ? "text-[19px]" : "text-[14px]"}`}>
          {name}
        </text>
      )}
    </>
  );
}

function Card({
  part,
  logo,
  names,
}: {
  part: PreviewNode;
  logo: boolean;
  names?: Names;
}) {
  const { x, y, width, height, icon, tint, name, type } = part;
  const narrow = width < CARD.width;
  return (
    <g data-kind={tint} className="text-(--tint-text)">
      <rect
        {...{ x, y, width, height }}
        rx={18}
        vectorEffect="non-scaling-stroke"
        className="fill-(--raised) stroke-border"
      />
      {icon && logo && (
        <g className={names ? "lg:hidden" : ""}>
          <LogoAt icon={icon} x={x + width / 2} y={y + height / 2} size={60} />
        </g>
      )}
      {icon && names === "under" && (
        <foreignObject {...{ x, y, width, height }} className="max-lg:hidden">
          <div className="flex h-full flex-col items-center justify-center gap-1.5 px-2 text-center">
            <Logo icon={icon} size={34} />
            <div className="line-clamp-2 text-[19px] leading-5.5 font-semibold text-foreground">
              {name}
            </div>
          </div>
        </foreignObject>
      )}
      {icon && names === "beside" && (
        <foreignObject {...{ x, y, width, height }} className="max-lg:hidden">
          <div className={`flex h-full items-center text-foreground ${narrow ? "gap-2 px-2.5" : "gap-2.5 px-3"}`}>
            <Tile icon={icon} kind={tint!} size={narrow ? 32 : 36} />
            <div className="min-w-0 flex-1">
              <div className={`line-clamp-2 leading-4.5 font-semibold break-words ${narrow ? "text-[13px]" : "text-[14px]"}`}>
                {name}
              </div>
              <div className="truncate text-[12px] leading-4 text-muted-foreground">
                {type}
              </div>
            </div>
          </div>
        </foreignObject>
      )}
    </g>
  );
}

// `names` is for the one large picture in a place. Traffic moves on its lines.
export function Drawing({
  preview,
  names,
  tight = false,
  className = "",
}: {
  preview: ProjectPreview;
  names?: Names;
  // Fills its space, however small the diagram is.
  tight?: boolean;
  className?: string;
}) {
  const { bounds, nodes, edges, componentCount } = preview;
  const live = !!names;
  const padding = live ? 8 : 56;
  // A small diagram isn't blown up to fill the space.
  const width = Math.max(bounds.width + padding * 2, tight ? 0 : live ? 1100 : MIN_WIDTH);
  const height = Math.max(bounds.height + padding * 2, live ? 0 : MIN_HEIGHT);
  const x = bounds.x + (bounds.width - width) / 2;
  const y = bounds.y + (bounds.height - height) / 2;
  const readable = width <= WIDEST_NAMED ? names : undefined;
  const logo = componentCount <= MOST_LOGOS;
  return (
    <svg
      aria-hidden
      viewBox={`${x} ${y} ${width} ${height}`}
      data-live={live || undefined}
      className={`drawing ${className}`}>
      {nodes.map((n, i) => n.kind === "group" && <Area key={i} area={n} names={readable} />)}
      {edges.map((edge, i) => {
        const d = route(edge);
        return (
          <g key={i}>
            <path
              d={d}
              strokeWidth={live ? 1.5 : 1.25}
              strokeDasharray={edge.dashed ? "4 4" : undefined}
              vectorEffect="non-scaling-stroke"
              className="fill-none stroke-(--line)"
            />
            {logo && <path d={d} vectorEffect="non-scaling-stroke" className="traffic" />}
          </g>
        );
      })}
      {nodes.map(
        (n, i) => n.kind === "component" && <Card key={i} part={n} logo={logo} names={readable} />,
      )}
    </svg>
  );
}

// A small picture of a diagram, on the same dots as the canvas.
export function DiagramPreview({
  preview,
  className = "",
}: {
  preview: ProjectPreview | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={`@container relative block aspect-16/10 overflow-hidden ${dots} ${className}`}>
      {preview ? (
        <Drawing preview={preview} className="absolute inset-0 size-full" />
      ) : (
        <span className="absolute inset-0 grid place-items-center text-xs text-muted-foreground">
          <span className="hidden bg-(--canvas) px-2 py-1 @min-[9rem]:block">Nothing on it yet</span>
        </span>
      )}
    </span>
  );
}
