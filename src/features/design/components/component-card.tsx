"use client";

import { Icon } from "@iconify/react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import type { Frame, SimNode } from "@/lib/simulation/types";
import { machineOf, readingOf } from "../reading";
import { healthOf, NODE, type SceneNode } from "../scene";
import { Machine } from "./machine";

function statusOf(config: SimNode, frames: Frame[]) {
  const now = frames.at(-1)?.nodes[config.id];
  if (!now) return { text: "", tone: "" };
  const health = healthOf(now);
  if (health === "hot") {
    return { text: `Losing ${formatRateCompact(now.dropped)}/s`, tone: "hot" };
  }
  if (now.queue >= 1) {
    return { text: `${formatRateCompact(now.queue)} waiting`, tone: "warm" };
  }
  if (health === "warm") return { text: "Nearly full", tone: "warm" };
  return { text: "", tone: "" };
}

export function ComponentCard({
  node,
  config,
  frames,
  moving,
  selected = false,
  onSelect,
}: {
  node: SceneNode;
  config: SimNode;
  frames: Frame[];
  moving: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const now = frames.at(-1)?.nodes[node.id];
  const status = statusOf(config, frames);
  const limit = config.capacity * config.instances;
  const Tag = onSelect ? "button" : "div";

  return (
    <Tag
      type={onSelect ? "button" : undefined}
      aria-pressed={onSelect ? selected : undefined}
      onClick={onSelect}
      className="solid relative block rounded-[14px] p-2 text-left"
      style={{ width: NODE.width, height: NODE.height }}>
      <span className="flex h-6 items-center gap-2 px-1">
        <Icon icon={node.icon} className="size-4 shrink-0" />
        <span className="truncate text-[13px] font-medium">{node.label}</span>
        {status.text && (
          <span
            className="ml-auto shrink-0 text-[11px] font-medium"
            style={{ color: `var(--${status.tone})` }}>
            {status.text}
          </span>
        )}
      </span>
      <span className="mt-1.5 block">
        <Machine
          kind={machineOf[node.preset]}
          reading={readingOf(config, frames)}
          width={NODE.width - 16}
          height={70}
          moving={moving}
        />
      </span>
      <span className="flex h-6.5 items-end justify-between px-1 text-[11.5px] text-muted-foreground">
        <span>
          <b className="font-medium text-foreground">
            {formatRateCompact(now?.offered ?? 0)}
          </b>
          /s {node.preset === "client" ? "sent" : "in"}
        </span>
        {Number.isFinite(limit) && (
          <span>{formatRateCompact(limit)}/s max</span>
        )}
      </span>
    </Tag>
  );
}
