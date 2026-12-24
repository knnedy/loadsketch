import { kindOf } from "@/lib/topology/kinds";
import type { PreviewEdge, ProjectPreview } from "@/lib/topology/preview";

const PADDING_RATIO = 0.1;
const MIN_WIDTH = 520;
const MIN_HEIGHT = 325; // 16:10, matching the thumbnail
const MARKER_RADIUS = 4;

function curve({ x1, y1, x2, y2, axis }: PreviewEdge) {
  if (axis === "x") {
    const mid = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
  }
  const mid = (y1 + y2) / 2;
  return `M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`;
}

export function ProjectPreviewSvg({ preview }: { preview: ProjectPreview }) {
  const { bounds, nodes, edges } = preview;

  // A floor on the view size keeps a one-node diagram from blowing up to fill
  // the whole thumbnail.
  const pad = Math.max(bounds.width, bounds.height) * PADDING_RATIO;
  const viewWidth = Math.max(bounds.width + pad * 2, MIN_WIDTH);
  const viewHeight = Math.max(bounds.height + pad * 2, MIN_HEIGHT);
  const viewX = bounds.x + bounds.width / 2 - viewWidth / 2;
  const viewY = bounds.y + bounds.height / 2 - viewHeight / 2;

  return (
    <svg
      viewBox={`${viewX} ${viewY} ${viewWidth} ${viewHeight}`}
      preserveAspectRatio="xMidYMid meet"
      className="h-full w-full"
      aria-hidden="true">
      {nodes
        .filter((n) => n.kind === "group")
        .map((n, i) => (
          <rect
            key={`group-${i}`}
            x={n.x}
            y={n.y}
            width={n.width}
            height={n.height}
            rx={12}
            strokeWidth={1}
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
            style={{
              fill: "color-mix(in oklch, var(--muted-foreground) 6%, transparent)",
              stroke:
                "color-mix(in oklch, var(--muted-foreground) 45%, transparent)",
            }}
          />
        ))}

      {edges.map((e, i) => (
        <path
          key={`edge-${i}`}
          d={curve(e)}
          fill="none"
          strokeWidth={1.5}
          strokeDasharray={e.dashed ? "4 3" : undefined}
          vectorEffect="non-scaling-stroke"
          style={{ stroke: "var(--line)" }}
        />
      ))}

      {nodes
        .filter((n) => n.kind === "component")
        .map((n, i) => (
          <rect
            key={`node-${i}`}
            data-kind={n.category && kindOf(n.category)}
            x={n.x}
            y={n.y}
            width={n.width}
            height={n.height}
            rx={16}
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
            style={{ fill: "var(--tint)", stroke: "var(--tint-line)" }}
          />
        ))}

      {edges.map((e, i) => (
        <circle
          key={`marker-${i}`}
          cx={e.x2}
          cy={e.y2}
          r={MARKER_RADIUS}
          style={{ fill: "var(--line)" }}
        />
      ))}
    </svg>
  );
}
