"use client";

import { Tile } from "@/components/tile";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { MAX_LABEL_LENGTH } from "@/lib/topology/limits";
import type { TopologyEdgeData } from "@/lib/topology/types";
import { isPart, lookOf, nameOf } from "@/lib/topology/kinds";

function End({ id }: { id: string }) {
  const node = useTopologyStore((s) => s.nodes.find((item) => item.id === id));
  const { goTo } = useDiagram();
  if (!node) return null;
  const look = isPart(node) ? lookOf(node.data) : null;
  return (
    <button
      type="button"
      title={`Go to ${nameOf(node)}`}
      onClick={() => goTo({ kind: "node", id })}
      className="press flex w-22 shrink-0 flex-col items-center gap-2 rounded-[10px] py-2 hover:bg-(--hover)">
      {look && <Tile icon={look.icon} kind={look.kind} size={44} />}
      <span className="line-clamp-2 w-full px-1 text-center text-xs leading-4 font-medium wrap-break-word">
        {nameOf(node)}
      </span>
    </button>
  );
}

const Head = ({ flip = false }: { flip?: boolean }) => (
  <svg aria-hidden viewBox="0 0 8 10" className={`h-2.5 w-2 shrink-0 ${flip ? "rotate-180" : ""}`}>
    <polygon points="0,0 8,5 0,10" fill="currentColor" />
  </svg>
);

// The link as it is on the canvas, between its two ends. Its label is written
// on the line itself.
export function LinkStrip({
  source,
  target,
  data,
  waits,
  hot,
  onLabel,
}: {
  source: string;
  target: string;
  data: TopologyEdgeData;
  waits: boolean;
  hot: boolean;
  onLabel: (label: string) => void;
}) {
  const label = data.label ?? "";
  return (
    <div className="flex items-start px-2 pt-1 pb-3">
      <End id={source} />
      <div
        className={`relative mt-2 flex h-11 min-w-0 flex-1 items-center ${hot ? "text-(--hot-fill)" : "text-(--line)"}`}>
        {data.direction === "bidirectional" && <Head flip />}
        <span className={`h-0 flex-1 border-t-2 border-current ${waits ? "" : "border-dashed"}`} />
        {data.direction !== "none" && <Head />}
        <input
          aria-label="Label on the link"
          placeholder="Add a label"
          value={label}
          maxLength={MAX_LABEL_LENGTH}
          onChange={(event) => onLabel(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
          className="absolute top-1/2 left-1/2 h-7 max-w-[calc(100%-28px)] min-w-10 -translate-1/2 rounded-md border bg-card px-1.5 text-center text-xs font-medium text-foreground field-sizing-content placeholder:font-normal placeholder:text-muted-foreground hover:border-(--line) focus-visible:border-primary focus-visible:outline-none!"
        />
      </div>
      <End id={target} />
    </div>
  );
}
