"use client";

import { ArrowUpRight } from "lucide-react";
import { Disclosure, Figures } from "@/components/controls";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { formatLatency } from "@/lib/simulation/latency-display";
import { clock } from "@/lib/simulation/recording";
import { slownessOf, waitOf } from "@/lib/simulation/slowness";
import type { LatencyHop } from "@/lib/simulation/summary";
import { useRun } from "../run-provider";
import { useGoTo } from "../use-run-actions";
import { Nearby } from "./nearby";
import { Place } from "./place";

// Shorter than this, waiting would be a sliver nobody can see.
const VISIBLE_WAIT = 0.05;

// Work is solid, and waiting for a turn is the lighter end of the same bar.
function Bar({ hop, longest, lead }: { hop: LatencyHop; longest: number; lead: boolean }) {
  const ink = lead ? "bg-(--answered)" : "bg-(--line)";
  const wait = waitOf(hop) / hop.ownMs;
  return (
    <span className="mt-1.5 block h-1.5 rounded-full bg-(--track)">
      <span className="flex h-full min-w-1.5 gap-0.5" style={{ width: `${(hop.ownMs / longest) * 100}%` }}>
        <span className={`h-full min-w-1 flex-1 rounded-full ${ink}`} />
        {wait >= VISIBLE_WAIT && (
          <span className={`h-full shrink-0 rounded-full opacity-45 ${ink}`} style={{ width: `${Math.min(0.95, wait) * 100}%` }} />
        )}
      </span>
    </span>
  );
}

// How long answers take, which step takes the longest, and what would help.
function Speed() {
  const latency = useRun((s) => s.run.summary?.latency);
  const names = useRun((s) => s.names);
  const goTo = useGoTo();
  const slowness = slownessOf(latency);
  if (!latency || !slowness) return null;
  const { slowest, why } = slowness;
  const { path, peak } = latency;
  const waits = path.some((hop) => waitOf(hop) / hop.ownMs >= VISIBLE_WAIT);
  return (
    <section className="border-t px-4 pt-3 pb-2">
      <h3 className="font-medium">How long an answer takes</h3>
      <div className="mt-2">
        <Figures
          items={[
            { name: "half within", value: formatLatency(latency.p50) },
            { name: "95% within", value: formatLatency(latency.p95) },
            { name: "99% within", value: formatLatency(latency.p99) },
          ]}
        />
      </div>
      <p className="mt-3 leading-5 text-pretty text-muted-foreground">
        <span className="font-medium text-foreground">
          {names.get(slowest.id)} {path.length > 1 ? "takes the longest" : "takes all of it"}.
        </span>{" "}
        {why}
      </p>
      <ul className="-mx-2 mt-1.5">
        {path.map((hop) => (
          <li key={hop.id}>
            <Place
              id={hop.id}
              name={names.get(hop.id) ?? ""}
              value={<span className={hop === slowest ? "font-semibold" : "text-muted-foreground"}>{formatLatency(hop.ownMs)}</span>}
              onOpen={() => goTo({ kind: "node", id: hop.id }, peak.at)}>
              <Bar hop={hop} longest={slowest.ownMs} lead={hop === slowest} />
            </Place>
          </li>
        ))}
      </ul>
      <p className="mt-1 mb-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm leading-4.5 text-muted-foreground">
        {waits && (
          <>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="h-1.5 w-3 rounded-full bg-(--answered)" /> working
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="h-1.5 w-3 rounded-full bg-(--answered) opacity-45" /> waiting for a turn
            </span>
          </>
        )}
        <span>At its slowest, {clock(peak.at)}</span>
      </p>
    </section>
  );
}

function Rows({ rows }: { rows: [string, number][] }) {
  return (
    <dl className="space-y-1.5">
      {rows.map(([name, value]) => (
        <div key={name} className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="font-medium">{formatRateCompact(Math.round(value))}</dd>
        </div>
      ))}
    </dl>
  );
}

function Numbers() {
  const summary = useRun((s) => s.run.summary);
  if (!summary) return null;
  const some = ([, value]: [string, number]) => value >= 1;
  const ends: [string, number][] = [
    ["Sent", summary.generated],
    ["Answered", summary.succeeded],
  ];
  const lost: [string, number][] = [
    ["No answer", summary.generated - summary.succeeded],
    ["Lost after a hand-off", summary.lost],
  ];
  const tries: [string, number][] = [
    ["Refused", summary.dropped],
    ["Of those, over a rate limit", summary.throttled],
    ["Of those, while it was down", summary.unavailable],
    ["Gave up waiting", summary.timedOut],
    ["Stopped by a breaker", summary.shortCircuited],
    ["Tried again", summary.retried],
  ];
  const along = tries.filter(some);
  return (
    <Disclosure title="Every request">
      <Rows rows={[...ends, ...lost.filter(some)]} />
      {along.length > 0 && (
        <div>
          <p className="mb-2 text-sm leading-4.5 text-pretty text-muted-foreground">
            On the way. Every try counts here, so one request can be in it more than once.
          </p>
          <Rows rows={along} />
        </div>
      )}
    </Disclosure>
  );
}

// Everything about the run that the first look leaves out, most useful first.
export function Details() {
  const looped = useRun((s) => s.run.looped);
  return (
    <>
      <Nearby />
      <Speed />
      <Numbers />
      <Disclosure title="How this is worked out">
        <p className="text-sm leading-4.5 text-pretty text-muted-foreground">
          The run moves average traffic through your design in steps of 0.1
          seconds, so read it as the shape of a failure and not a forecast.
          Sizes are assumptions until you set them. Response times are estimates,
          for the requests that were answered.
          {looped && " Work that goes round a loop arrives one step later."}
        </p>
        {/* In a new tab, because a run is lost when you leave it. */}
        <a
          href="/numbers"
          target="_blank"
          className="mt-3 flex w-fit items-center gap-1 text-sm font-medium underline decoration-(--line) underline-offset-3 hover:decoration-foreground">
          How the numbers are made
          <ArrowUpRight aria-hidden className="size-4 text-muted-foreground" />
        </a>
      </Disclosure>
    </>
  );
}
