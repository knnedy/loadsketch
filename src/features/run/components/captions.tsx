"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { NodeToolbar, Position, useInternalNode, useViewportStore } from "@xyflow/react";
import { useShallow } from "zustand/react/shallow";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { cacheAt } from "@/lib/simulation/cache";
import { idleCopies, partLeft } from "@/lib/simulation/copies";
import { captionAt } from "@/lib/simulation/growth";
import { formatLatency } from "@/lib/simulation/latency-display";
import { asIn, timesSlower } from "@/lib/simulation/slow";
import type { SimNode } from "@/lib/simulation/types";
import { useRun } from "../run-provider";

const BLOCKS = 12;

interface Place {
  id: string;
  // Above the bar that a selected component has.
  raised: boolean;
}

// Half of a wide caption. Closer to a side than this, it lines up with its card.
const HALF = 120;

function useAlign(id: string) {
  const node = useInternalNode(id);
  const at = node ? node.internals.positionAbsolute.x + (node.measured.width ?? 0) / 2 : 0;
  return useViewportStore(({ transform: [x, , zoom], width }) => {
    const middle = x + at * zoom;
    return middle + HALF > width ? "end" : middle < HALF ? "start" : "center";
  });
}

// Room for the headline of a run, and for a caption between it and a card.
const HEADLINE = 72;
const TALL = 64;

function useUnderHeadline(id: string) {
  const node = useInternalNode(id);
  const top = node?.internals.positionAbsolute.y ?? 0;
  return useViewportStore(({ transform: [, y, zoom] }) => y + top * zoom < HEADLINE + TALL);
}

// Says what a component is doing while it happens. It keeps its size at every
// zoom, so it can always be read.
function Caption({ id, raised, hot, children, above }: Place & {
  hot: boolean;
  children: ReactNode;
  above?: ReactNode;
}) {
  const align = useAlign(id);
  const below = useUnderHeadline(id);
  return (
    <NodeToolbar
      nodeId={id}
      isVisible
      align={align}
      position={below ? Position.Bottom : Position.Top}
      offset={raised && !below ? 60 : 8}
      // On a phone the settings are open then, and say the same.
      className={`pointer-events-none ${raised ? "max-sm:hidden" : ""}`}>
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

// Some of its copies are down. Their requests fail until somebody notices.
export function LossCaption(place: Place) {
  const { id } = place;
  const now = useRun((s) => s.run.frames[s.second - 1]?.nodes[id]);
  const left = partLeft(now);
  if (!now || !left || now.starting) return null;
  const { up, all } = left;
  const failing = now.unavailable >= 0.5;
  const blocks = all <= BLOCKS && (
    <div aria-hidden className="mb-1.5 flex gap-1">
      {Array.from({ length: all }, (_, i) => (
        <span key={i} data-gone={i >= up || undefined} className="copy-block" />
      ))}
    </div>
  );
  return (
    <Caption {...place} hot={failing} above={blocks}>
      {all - up} of {all} copies down
      {failing ? ". Nobody has noticed yet" : up === 1 ? ". The other takes over" : `. The other ${up} take over`}
    </Caption>
  );
}

// How long a request takes now, because it was slowed down.
export function SlowCaption({ config, ...place }: Place & { config: SimNode }) {
  const text = useRun((s) => {
    const { id } = place;
    const now = s.run.frames[s.second - 1]?.nodes[id];
    if (!now?.slow || captionAt(config, id, s.run.frames, s.second)) return null;
    return `${timesSlower(now.slow)}, ${formatLatency(asIn(config, now).latencyMs)} each`;
  });
  if (!text) return null;
  return (
    <Caption {...place} hot={false}>
      {text}
    </Caption>
  );
}

// Copies of a worker that get nothing, while messages wait.
export function IdleCaption(place: Place) {
  const { id } = place;
  const text = useRun((s) => {
    const frame = s.run.frames[s.second - 1];
    const now = frame?.nodes[id];
    const config = s.configs.get(id);
    if (!now || !config || now.down || now.lost) return null;
    const { useful } = config;
    const idle = idleCopies(config, now);
    const waiting = s.run.graph.edges.some(({ source, target }) => target === id && frame.nodes[source].queue >= 1);
    return idle > 0 && waiting
      ? `${useful} ${useful === 1 ? "partition" : "partitions"}, so ${idle} ${idle === 1 ? "copy has" : "copies have"} nothing to do`
      : null;
  });
  if (!text) return null;
  return (
    <Caption {...place} hot={false}>
      {text}
    </Caption>
  );
}

// Where the requests of a cache go while it can't answer them.
export function CacheCaption({ config, ...place }: Place & { config: SimNode }) {
  const { id } = place;
  const text = useRun((s) => {
    const frame = s.run.frames[s.second - 1];
    const doing = cacheAt(config, frame);
    if (!doing || doing === "partly" || (s.moment?.kind === "fix" && s.moment.says.has(id))) return null;
    if (doing === "filling") {
      return `Filling up again. Answers ${Math.round(frame.nodes[id].hits! * 100)}%`;
    }
    const behind = s.graph.edges.filter(({ source, share }) => source === id && share > 0);
    const who = behind.length === 1 ? s.names.get(behind[0].target) : "What's behind it";
    return `${who} gets everything now`;
  });
  if (!text) return null;
  return (
    <Caption {...place} hot={false}>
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
