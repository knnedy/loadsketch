"use client";

import { NodeToolbar, Position } from "@xyflow/react";
import { useShallow } from "zustand/react/shallow";
import { captionAt } from "@/lib/simulation/growth";
import type { SimNode } from "@/lib/simulation/types";
import { useRun } from "../run-provider";

const BLOCKS = 12;
const inks = { hot: "text-(--hot)", ok: "text-foreground", plain: "text-foreground" };

// Says what a component does about its copies while it happens. It keeps its
// size at every zoom, so it can always be read.
export function CopiesCaption({
  id,
  config,
  raised,
}: {
  id: string;
  config: SimNode;
  // Above the bar that a selected component has.
  raised: boolean;
}) {
  const caption = useRun(useShallow((s) => captionAt(config, id, s.run.frames, s.second)));
  if (!caption) return null;
  const { text, tone, copies, starting } = caption;
  return (
    <NodeToolbar nodeId={id} isVisible position={Position.Top} offset={raised ? 60 : 8} className="pointer-events-none">
      <div className="panel copies-caption px-3 py-2 text-[13px] leading-4.5 whitespace-nowrap tabular-nums">
        {copies + starting <= BLOCKS && (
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
        )}
        <span className={`font-medium ${inks[tone]}`}>{text}</span>
      </div>
    </NodeToolbar>
  );
}
