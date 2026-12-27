"use client";

import { formatRateCompact } from "@/lib/simulation/capacity";
import { formatLatency } from "@/lib/simulation/latency-display";
import { Section } from "@/components/controls";
import { clock } from "@/lib/simulation/recording";
import { useRun } from "../run-provider";
import { useGoTo } from "../use-run-actions";
import { Nearby } from "./nearby";

// Which components a slow request spends its time in.
function SlowPath() {
  const latency = useRun((s) => s.run.summary?.latency);
  const names = useRun((s) => s.names);
  const goTo = useGoTo();
  if (!latency?.path.length) return null;
  const { path, peak } = latency;
  const longest = Math.max(...path.map((hop) => hop.ownMs));
  return (
    <Section title="Where time goes" aside={`at its slowest, ${clock(peak.at)}`}>
      <ul className="-mx-2">
        {path.map((hop) => (
          <li key={hop.id}>
            <button
              type="button"
              onClick={() => goTo({ kind: "node", id: hop.id }, peak.at)}
              className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-(--hover)">
              <span className="flex justify-between gap-3">
                <span className="truncate">{names.get(hop.id)}</span>
                <span className="font-medium">{formatLatency(hop.ownMs)}</span>
              </span>
              <span className="mt-1.5 block h-1.5 rounded-full bg-(--track)">
                <span
                  className="block h-full min-w-1.5 rounded-full bg-primary"
                  style={{ width: `${(hop.ownMs / longest) * 100}%` }}
                />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Numbers() {
  const summary = useRun((s) => s.run.summary);
  if (!summary) return null;
  const { latency } = summary;
  const rows = [
    ["Sent", summary.generated],
    ["Answered", summary.succeeded],
    ["Refused or failed", summary.dropped],
    ["Lost after a hand-off", summary.lost],
    ["Gave up waiting", summary.timedOut],
    ["Turned away by rate limits", summary.throttled],
    ["Refused while down", summary.unavailable],
    ["Stopped by a breaker", summary.shortCircuited],
    ["Extra from retries", summary.retried],
  ].filter(([, value], i) => i < 2 || (value as number) >= 1);
  return (
    <Section title="All the numbers">
      <dl className="space-y-1.5">
        {rows.map(([name, value]) => (
          <div key={name} className="flex justify-between">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="font-medium">{formatRateCompact(value as number)}</dd>
          </div>
        ))}
        {latency && (
          <>
            <div className="flex justify-between border-t pt-2">
              <dt className="text-muted-foreground">Half of answers within</dt>
              <dd className="font-medium">{formatLatency(latency.p50)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">95% within</dt>
              <dd className="font-medium">{formatLatency(latency.p95)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">99% within (p99)</dt>
              <dd className="font-medium">{formatLatency(latency.p99)}</dd>
            </div>
          </>
        )}
      </dl>
    </Section>
  );
}

// Everything about the run that the first look leaves out.
export function Details() {
  const looped = useRun((s) => s.run.looped);
  return (
    <>
      <div className="p-4">
        <Nearby />
      </div>
      <SlowPath />
      <Numbers />
      <Section title="How this is worked out">
        <p className="text-xs leading-4.5 text-muted-foreground">
          The run is simulated in steps of 0.1 seconds with average traffic, so
          read it as the shape of a failure and not a forecast. Capacities are
          assumptions until you set them. Response times are estimates for the
          requests that were answered: each component works on capacity × time
          per request at once, and components are slow independently of each
          other. Waiting only adds time where there is a waiting line.
          {looped && " Work that goes round a loop arrives one step later."}
        </p>
      </Section>
    </>
  );
}
