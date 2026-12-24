"use client";

import { memo, useMemo } from "react";
import {
  NodeResizer,
  useViewportStore,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useRun } from "@/features/run/run-provider";
import type { TopologyGroupData } from "@/lib/topology/types";
import { healthOf, perSecond } from "@/lib/simulation/recording";
import { EditableName } from "../components/editable-name";

const words = { hot: "Losing requests", warm: "Close to its limit" };

// What is inside, as one line: how much comes in, and the worst state.
function useGroupState(id: string) {
  const frame = useRun((s) => s.run.frames[s.second - 1]);
  // A joined string is stable, so dragging doesn't redraw the group.
  const key = useTopologyStore((s) => {
    const inside = new Set(
      s.nodes.filter((n) => n.parentId === id).map((n) => n.id),
    );
    const inbound = s.edges.filter(
      (edge) => inside.has(edge.target) && !inside.has(edge.source),
    );
    return JSON.stringify([[...inside], inbound.map((edge) => edge.id)]);
  });
  const [inside, inbound] = useMemo(
    () => JSON.parse(key) as [string[], string[]],
    [key],
  );
  if (!frame) return { inflow: 0, worst: null };
  const inflow = inbound.reduce(
    (sum, edge) => sum + (frame.edges[edge]?.flow ?? 0),
    0,
  );
  const states = inside.map((node) => healthOf(frame.nodes[node]));
  const worst = (["hot", "warm"] as const).find((h) => states.includes(h));
  return { inflow, worst: worst ?? null };
}

export const GroupNode = memo(function GroupNode({
  id,
  data,
  selected,
}: NodeProps<Node<TopologyGroupData, "group-container">>) {
  const readOnly = useTopologyStore((s) => s.readOnly);
  const renameGroup = useTopologyStore((s) => s.renameGroup);
  const { inflow, worst } = useGroupState(id);
  const far = useViewportStore((s) => s.transform[2] < 0.45);
  return (
    <>
      <NodeResizer
        minWidth={220}
        minHeight={160}
        isVisible={selected && !readOnly}
        handleClassName="resize-handle"
        lineClassName="resize-line"
      />
      <div
        className={`group-area size-full rounded-[20px] border ${selected ? "is-selected" : ""}`}
        style={{ "--own": data.color } as React.CSSProperties}>
        <div
          className={`flex h-12 items-center gap-2 px-4 ${far ? "text-xl" : "text-[13px]"}`}>
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-[3px]"
            style={{ background: data.color }}
          />
          <EditableName
            value={data.label}
            readOnly={readOnly}
            label="Group name"
            onChange={(label) => renameGroup(id, label)}
            className="min-w-0 truncate font-semibold"
          />
          {!far && (
            <span
              data-health={worst ?? "fine"}
              className="ml-auto flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
              {worst && (
                <span className="font-medium text-(--health-text)">
                  {words[worst]}
                </span>
              )}
              {inflow >= 0.5 && <span>{perSecond(inflow)} in</span>}
            </span>
          )}
        </div>
      </div>
    </>
  );
});
