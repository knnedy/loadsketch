"use client";

import { useMemo, useRef, useState } from "react";
import {
  NodeResizer,
  useViewportStore,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { Check } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { groupColorPalette } from "@/lib/catalog/group-colors";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { useThrottledSimulation } from "@/features/run/hooks/use-throttled-simulation";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { TopologyGroupData } from "@/lib/topology/types";
import { MAX_LABEL_LENGTH } from "@/lib/topology/limits";

type GroupNodeType = Node<TopologyGroupData, "group-container">;

const RATE_THRESHOLD = 0.5;

// Same point where nodes and edges drop their small text.
const DETAIL_ZOOM = 0.6;

export function GroupNode({ id, data, selected }: NodeProps<GroupNodeType>) {
  const renameGroup = useTopologyStore((s) => s.renameGroup);
  const updateGroupColor = useTopologyStore((s) => s.updateGroupColor);
  const readOnly = useTopologyStore((s) => s.readOnly);

  // The edges that carry traffic into this group from outside it. Selecting
  // a joined string keeps the value stable, so the group only re-renders when
  // this set changes and not on every drag.
  const inboundKey = useTopologyStore((s) => {
    const inside = new Set<string>();
    for (const node of s.nodes) {
      if (node.parentId === id) inside.add(node.id);
    }
    if (inside.size === 0) return "";
    const ids: string[] = [];
    for (const edge of s.edges) {
      if (inside.has(edge.target) && !inside.has(edge.source)) {
        ids.push(edge.id);
      }
    }
    return ids.join("\n");
  });
  const inboundIds = useMemo(
    () => (inboundKey ? inboundKey.split("\n") : []),
    [inboundKey],
  );

  const inflow =
    useThrottledSimulation((s) => {
      if (!s.frame || inboundIds.length === 0) return null;
      let total = 0;
      for (const edgeId of inboundIds) {
        total += s.frame.edges[edgeId]?.flow ?? 0;
      }
      return total;
    }) ?? null;

  const detailed = useViewportStore((s) => s.transform[2] >= DETAIL_ZOOM);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data.label);
  // Enter and blur can both fire; only the first one counts.
  const settledRef = useRef(false);

  function startEditing() {
    settledRef.current = false;
    setDraft(data.label);
    setEditing(true);
  }

  function cancel() {
    settledRef.current = true;
    setEditing(false);
  }

  function commit() {
    if (settledRef.current) return;
    settledRef.current = true;
    const trimmed = draft.trim();
    if (trimmed && trimmed !== data.label) renameGroup(id, trimmed);
    setEditing(false);
  }

  const dot = (
    <span
      className="size-2 rounded-full"
      style={{ backgroundColor: data.color }}
    />
  );

  return (
    <>
      <NodeResizer
        minWidth={220}
        minHeight={160}
        isVisible={selected && !readOnly}
        handleStyle={{ width: 8, height: 8, borderRadius: 2 }}
        lineStyle={{ borderColor: "var(--primary)" }}
      />
      <div
        className="h-full w-full rounded-2xl border border-dashed"
        style={{
          borderColor: `color-mix(in oklch, ${data.color} 50%, transparent)`,
          backgroundColor: `color-mix(in oklch, ${data.color} 6%, transparent)`,
        }}
      />
      <div
        className="nodrag absolute -top-3 left-3.5 flex h-6 items-center gap-1.5 rounded-full border pr-2.5 pl-1 text-xs whitespace-nowrap text-foreground"
        style={{
          borderColor: `color-mix(in oklch, ${data.color} 55%, transparent)`,
          backgroundColor: `color-mix(in oklch, ${data.color} 16%, var(--card))`,
        }}>
        {readOnly ? (
          <span className="flex size-4 items-center justify-center">{dot}</span>
        ) : (
          <Popover>
            <PopoverTrigger
              aria-label="Group color"
              className="flex size-4 items-center justify-center rounded-full transition-transform outline-none hover:scale-125 focus-visible:ring-2 focus-visible:ring-primary/60">
              {dot}
            </PopoverTrigger>
            <PopoverContent
              side="bottom"
              align="start"
              className="flex w-auto gap-1.5 p-2">
              {groupColorPalette.map((color, index) => (
                <button
                  key={color}
                  aria-label={`Color ${index + 1}`}
                  onClick={() => updateGroupColor(id, color)}
                  className="relative flex h-5 w-5 items-center justify-center rounded-full transition-transform hover:scale-110"
                  style={{
                    backgroundColor: color,
                    boxShadow:
                      color === data.color
                        ? "0 0 0 2px var(--popover), 0 0 0 3.5px var(--foreground)"
                        : undefined,
                  }}>
                  {color === data.color && (
                    <Check
                      size={11}
                      className="text-neutral-900"
                      strokeWidth={3}
                    />
                  )}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        )}

        {editing ? (
          <input
            autoFocus
            value={draft}
            maxLength={MAX_LABEL_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") cancel();
            }}
            aria-label="Group name"
            className="w-32 bg-transparent font-semibold text-foreground outline-none"
          />
        ) : (
          <span
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (!readOnly) startEditing();
            }}
            className="font-semibold">
            {data.label}
          </span>
        )}

        {detailed && inflow !== null && inflow >= RATE_THRESHOLD && (
          <span
            title="Traffic entering this group"
            className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {formatRateCompact(inflow)}/s
          </span>
        )}
      </div>
    </>
  );
}
