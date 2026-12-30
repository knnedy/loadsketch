"use client";

import { useState } from "react";
import { Counter, primary } from "@/components/controls";
import { LoadChart, showsLimit } from "@/features/run/components/load-chart";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useNow, useRun } from "@/features/run/run-provider";
import { useFix } from "@/features/run/use-run-actions";
import { mostCopies } from "@/lib/simulation/autoscale";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { idleCopies, partLeft, sharesReads } from "@/lib/simulation/copies";
import { byPlaces } from "@/lib/simulation/hold";
import { estimateNodeLatency, formatLatency, latencyTitle } from "@/lib/simulation/latency-display";
import { healthOf, limitOf, perSecond } from "@/lib/simulation/recording";
import { asIn } from "@/lib/simulation/slow";
import type { NodeFrame, SimNode } from "@/lib/simulation/types";
import type { Kind } from "@/lib/topology/kinds";

const MOST_BLOCKS = 8;
const MOST_COPIES = 10000;

const copiesText = (count: number) => (count === 1 ? "1 copy" : `${count.toLocaleString("en")} copies`);

// A block for each copy. Dashed ones can still be added when it gets busy.
function CopyBlocks({ config, now, kind }: { config: SimNode; now?: NodeFrame; kind: Kind }) {
  const running = now?.copies ?? config.instances;
  const lost = now?.lost ?? 0;
  const most = Math.max(running + lost, mostCopies(config));
  const shown = Math.min(most, MOST_BLOCKS);
  const health = healthOf(now);
  const fill = health === "hot" ? "var(--hot-fill)" : health === "warm" ? "var(--warm-fill)" : "var(--answered)";
  return (
    <div
      aria-hidden
      data-kind={kind}
      style={{ "--fill": fill } as React.CSSProperties}
      className="flex min-w-0 flex-1 items-center gap-1">
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className="copy" data-gone={(i >= running && i < running + lost) || undefined} data-spare={i >= running + lost || undefined}>
          {now && !now.down && i < running && (
            <span style={{ transform: `scaleY(${Math.min(1, now.utilization)})` }} />
          )}
        </span>
      ))}
      {most > shown && (
        <span className="pl-1 text-xs text-muted-foreground">+{(most - shown).toLocaleString("en")}</span>
      )}
    </div>
  );
}

export interface CopiesSetting {
  value: number;
  changed: boolean;
  onChange: (value: number) => void;
  onReset: () => void;
}

// The copies next to the total they make, so one more shows what it adds.
function Size({
  config,
  now,
  kind,
  single,
  alone,
  copies,
}: {
  config: SimNode;
  now?: NodeFrame;
  kind: Kind;
  single?: boolean;
  alone?: boolean;
  // Left out when the number follows the traffic by itself.
  copies?: CopiesSetting;
}) {
  // Workers only get as many messages at a time as there are partitions.
  const { useful } = config;
  const idle = idleCopies(config, now);
  const client = useRun((s) => s.graph.nodes.find(({ role }) => role === "source")?.id);
  const { select } = useDiagram();
  const waits = useRun((s) =>
    s.graph.edges.some(({ source, mode, share }) => source === config.id && mode === "sync" && share > 0),
  );
  return (
    <div className={single ? "mt-1" : "mt-3"}>
      <div className="flex min-h-8.5 items-center justify-between gap-4 empty:hidden">
        {!single && <CopyBlocks config={config} now={now} kind={kind} />}
        {copies && (
          <Counter label="Copies" value={copies.value} low={1} high={MOST_COPIES} onChange={(next) => copies.onChange(Math.min(MOST_COPIES, Math.max(1, next)))} />
        )}
      </div>
      <p className="mt-1.5 text-xs leading-4.5 text-muted-foreground">
        {alone && "One file on one machine, so it can't have copies. "}
        {single ? placesText(asIn(config, now), waits) : sizeText(config, waits, now)}
        {idle > 0 && ` There ${useful === 1 ? "is 1 partition" : `are ${useful} partitions`} to read, so ${copiesText(idle)} ${idle === 1 ? "gets" : "get"} no work.`}
        {sharesReads(config) && ` ${writesText(config, now)}`}
        {sharesReads(config) && client && (
          <button type="button" onClick={() => select([client])} className="ml-1 text-primary hover:underline">
            Change that
          </button>
        )}
        {copies?.changed && (
          <button type="button" aria-label="Reset Copies" onClick={copies.onReset} className="ml-2 text-primary hover:underline">
            Reset
          </button>
        )}
      </p>
    </div>
  );
}

// Why it can't do more in a second: it only takes so many at the same time.
function placesText({ atOnce, latencyMs, instances }: SimNode, waits: boolean) {
  const longer = waits ? ", and longer when they wait for something else" : "";
  return `${instances > 1 ? "Each takes" : "It takes"} ${atOnce.toLocaleString("en")} at once, ${formatLatency(latencyMs)} each${longer}.`;
}

function writesText(config: SimNode, now?: NodeFrame) {
  const writes = Math.round((1 - (now?.reading ?? config.reading)) * 100);
  if (writes === 0) return "They share the reading, and nothing here writes.";
  const part = writes === 100 ? "that is all it gets" : `that is ${writes}% of its requests`;
  return `Every copy has to do each write, and ${part}.`;
}

function sizeText(given: SimNode, waits: boolean, now?: NodeFrame) {
  const config = asIn(given, now);
  const why = byPlaces(config) ? ` ${placesText(config, waits)}` : "";
  return copiesLine(config, now) + why;
}

function copiesLine(config: SimNode, now?: NodeFrame) {
  const running = now?.copies ?? config.instances;
  const each = perSecond(config.capacity);
  const starting = now?.starting ? `, ${now.starting} more starting` : "";
  const left = partLeft(now);
  if (left) return `${left.up} of ${left.all} copies up, ${each} each${starting}.`;
  const slow = now?.slow ? " while slowed down" : "";
  if (config.maxInstances > running) {
    return `${copiesText(running)} of ${each}${starting}${slow}. Grows to ${config.maxInstances} when busy.`;
  }
  return running === 1 ? `1 copy of ${each}${starting}${slow}.` : `${copiesText(running)}, ${each} each${starting}${slow}.`;
}

export const Big = ({ value, rest }: { value: string; rest: string }) => (
  <p className="flex flex-wrap items-baseline gap-x-2">
    <span className="text-[26px] leading-8 font-semibold tracking-tight">{value}</span>
    <span className="text-muted-foreground">{rest}</span>
  </p>
);

// What comes first about a component: what it can take, and once the run is
// on, how much of that is in use.
export function Lead({ id, kind, single, alone, copies }: { id: string; kind: Kind; single?: boolean; alone?: boolean; copies?: CopiesSetting }) {
  const plan = useRun((s) => s.graph.nodes.find((node) => node.id === id));
  const run = useRun((s) => s.run);
  const firstToBreak = useRun((s) => s.findings.problem?.id === id);
  const fixing = useRun((s) => s.fixing !== null);
  // On a phone the headline has no room for the button that fixes it.
  const [phone] = useState(() => matchMedia("(max-width: 639px)").matches);
  const { config: ran, now } = useNow(id);
  const fix = useFix();

  const config = ran ?? plan;
  if (!config) return null;
  const source = config.role === "source";
  const queue = config.role === "queue";
  const limited = !source && Number.isFinite(limitOf(config));
  // A rate limit below what its copies can do is what holds it back.
  const capped = limited && config.rateLimit > 0 && config.rateLimit < limitOf(config, now);
  const most = capped ? config.rateLimit : limitOf(config, now);
  if (!ran || !run.frames.length) {
    if (!limited) return null;
    return (
      <div className="px-4 pt-1 pb-5">
        <Big value={perSecond(most)} rest={capped ? "at most, by its rate limit" : queue ? "passed on at most" : "at most"} />
        <Size config={config} kind={kind} single={single} alone={alone} copies={copies} />
      </div>
    );
  }

  const latency = now && !now.down ? estimateNodeLatency(now) : null;
  const lost = now ? now.dropped + now.timedOut : 0;
  const busy = `${Math.round(Math.min(1, now?.utilization ?? 0) * 100)}% busy`;
  const state = now?.down
    ? "Down"
    : lost >= 0.5
      ? `Losing ${perSecond(lost)}`
      : limited
        ? busy
        : null;
  const summary = run.summary?.nodes.find((node) => node.id === id);
  const tooSmall =
    limited &&
    !!summary &&
    summary.firstRefusedAt !== null &&
    summary.peakUtilization > 0.99 &&
    // The headline already says this about the first thing to break.
    (phone || !firstToBreak);
  const line = !source && !queue && showsLimit(run.frames, config);
  const facts = [
    ...(config.buffer ? [{ name: "Waiting", value: formatRateCompact(now?.queue ?? 0) }] : []),
    // Only worth a line once it could run out.
    ...(now?.places && now.held! >= now.places / 2
      ? [{ name: "Held at once", value: `${formatRateCompact(Math.round(now.held!))} of ${formatRateCompact(now.places)}` }]
      : []),
    ...(latency
      ? [
          { name: "Typical answer", value: formatLatency(latency.p50) },
          { name: "Slowest 1%", value: formatLatency(latency.p99) },
        ]
      : []),
  ];

  return (
    <div className="px-4 pt-1 pb-5">
      <div className="flex items-start justify-between gap-3">
        <Big
          value={perSecond(now?.offered ?? 0)}
          rest={source ? "sent" : limited ? `of ${perSecond(most)}` : "arriving"}
        />
        {state && (
          <span
            data-health={healthOf(now)}
            className="mt-1 shrink-0 rounded-md border border-(--health) px-1.5 py-0.5 text-xs font-medium text-(--health-text)">
            {state}
          </span>
        )}
      </div>
      {limited && (
        <Size config={config} now={now} kind={kind} single={single} alone={alone} copies={copies} />
      )}
      <LoadChart frames={run.frames} config={config} className="mt-4 h-18" />
      <p className="mt-2 text-xs leading-4.5 text-muted-foreground">
        {queue ? "Waiting over the run." : source ? "Sent over the run." : "Arriving over the run."}
        {line && ` The dashed line is its limit${now?.copies ? ", which moves with its copies" : ""}.`}
      </p>
      {facts.length > 0 && (
        <dl title={latency ? latencyTitle(latency) : undefined} className="mt-4 space-y-1.5">
          {facts.map(({ name, value }) => (
            <div key={name} className="flex items-baseline justify-between gap-3">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {latency && (
        <p className="mt-1.5 text-xs leading-4.5 text-muted-foreground">
          Times are estimated, with everything it calls.
        </p>
      )}
      {tooSmall && (
        <div className="mt-4 rounded-lg bg-(--hot-tint) p-3">
          <p className="leading-4.5">It gets more than it can handle in this run.</p>
          <button
            type="button"
            disabled={fixing}
            onClick={() => void fix(id)}
            className={`${primary} mt-3 w-full disabled:opacity-60`}>
            {fixing ? "Finding the right size" : "Find the right size"}
          </button>
        </div>
      )}
    </div>
  );
}
