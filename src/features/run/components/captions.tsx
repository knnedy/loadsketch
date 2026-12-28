"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { NodeToolbar, Position } from "@xyflow/react";
import { useShallow } from "zustand/react/shallow";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { captionAt } from "@/lib/simulation/growth";
import type { SimNode } from "@/lib/simulation/types";
import { useRun } from "../run-provider";

const BLOCKS = 12;

interface Place {
  id: string;
  // Above the bar that a selected component has.
  raised: boolean;
}

// Says what a component is doing while it happens. It keeps its size at every
// zoom, so it can always be read.
function Caption({ id, raised, hot, children, above }: Place & {
  hot: boolean;
  children: ReactNode;
  above?: ReactNode;
}) {
  return (
    <NodeToolbar
      nodeId={id}
      isVisible
      position={Position.Top}
      offset={raised ? 60 : 8}
      className="pointer-events-none">
      <div className="panel caption px-3 py-2 text-name leading-4.5 whitespace-nowrap tabular-nums">
        {above}
        <span className={`font-medium ${hot ? "text-(--hot)" : ""}`}>{children}</span>
      </div>
    </NodeToolbar>
  );
}

export function CopiesCaption({ config, ...place }: Place & { config: SimNode }) {
  const { id } = place;
  const fixed = useRun((s) => s.moment?.kind === "fix" && s.moment.says.has(id));
  const caption = useRun(useShallow((s) => captionAt(config, id, s.run.frames, s.second)));
  if (!caption || fixed) return null;
  const { text, tone, copies, starting } = caption;
  const blocks = copies + starting <= BLOCKS && (
    <div aria-hidden className="mb-1.5 flex gap-1">
      {Array.from({ length: copies + starting }, (_, i) => (
        <span
          key={i}
          data-starting={i >= copies || undefined}
          data-tone={tone}
          className="copy-block"
        />
      ))}
    </div>
  );
  return (
    <Caption {...place} hot={tone === "hot"} above={blocks}>
      {text}
    </Caption>
  );
}

// What a fix just changed, on the component itself.
export function FixCaption(place: Place) {
  const text = useRun((s) => (s.moment?.kind === "fix" ? s.moment.says.get(place.id) : undefined));
  if (!text) return null;
  return (
    <Caption {...place} hot={false}>
      <Check aria-hidden className="mr-1.5 inline size-4 align-[-3px] text-(--ok)" strokeWidth={2.5} />
      {text}
    </Caption>
  );
}

// Marks the component that stops a climb, from the moment it does.
export function LimitCaption(place: Place) {
  const limit = useRun((s) => {
    const first = s.climb?.limits[0];
    return first?.id === place.id && s.second >= s.climb!.at ? first : null;
  });
  if (!limit) return null;
  const rate = `${formatRateCompact(limit.rate)}/s`;
  return (
    <Caption {...place} hot>
      {limit.kind === "rate" ? `Its rate limit is reached at ${rate}` : `Full when traffic reaches ${rate}`}
    </Caption>
  );
}
