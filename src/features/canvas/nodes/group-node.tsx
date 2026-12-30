"use client";

import "@/components/colours.css";
import { memo } from "react";
import {
  NodeResizer,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useGroupNow } from "@/features/run/use-group-now";
import { inkOf, paperOf } from "@/lib/catalog/colors";
import type { TopologyGroupData } from "@/lib/topology/types";
import { perSecond } from "@/lib/simulation/recording";
import { useDetail } from "../hooks/use-detail";
import { EditableName } from "../components/editable-name";

const words = { hot: "Losing requests", warm: "Close to its limit" };

export const GroupNode = memo(function GroupNode({
  id,
  data,
  selected,
}: NodeProps<Node<TopologyGroupData, "group-container">>) {
  const readOnly = useTopologyStore((s) => s.readOnly);
  const renameGroup = useTopologyStore((s) => s.renameGroup);
  const { inflow = 0, worst, down } = useGroupNow(id) ?? {};
  const aside = useTopologyStore((s) => s.aside.has(id));
  const far = useDetail() !== "full";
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
        className={`group-area size-full rounded-2xl border ${selected ? "is-selected" : ""}`}
        data-worst={worst}
        data-aside={aside || undefined}
        data-area={paperOf(data.color).id}
        data-ink={inkOf(data.ink)}>
        <div
          className={`@container flex h-12 items-center gap-2 px-4 ${far ? "text-xl" : "text-name"}`}>
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-xs bg-(--ink)"
          />
          <EditableName
            value={data.label}
            readOnly={readOnly}
            label="Group name"
            onChange={(label) => renameGroup(id, label)}
            className="min-w-0 truncate font-semibold text-(--ink)"
          />
          {!far && (
            <span
              data-health={worst ?? "fine"}
              className="ml-auto flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
              {worst && (
                <span className="font-medium whitespace-nowrap text-(--health-text) @max-[16rem]:hidden">
                  {down ? "Something is down" : words[worst]}
                </span>
              )}
              {inflow >= 0.5 && <span className={worst ? "@max-[20rem]:hidden" : ""}>{perSecond(inflow)} in</span>}
            </span>
          )}
        </div>
      </div>
    </>
  );
});
