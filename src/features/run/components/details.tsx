"use client";

import { Popover } from "@base-ui/react/popover";
import { ChevronUp } from "lucide-react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { formatLatency } from "@/lib/simulation/latency-display";
import { Section } from "@/components/controls";
import { clock } from "@/lib/simulation/recording";
import { Scroll } from "@/components/scroll";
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

function Totals() {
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
  const run = useRun((s) => s.run);
  if (!run.summary) return null;
  return (
    <Popover.Root>
      <Popover.Trigger className="press -my-1 -mr-2 ml-auto flex h-7 shrink-0 items-center gap-1 rounded-md px-2 font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground data-popup-open:bg-(--hover) data-popup-open:text-foreground">
        More
        <ChevronUp className="size-3.5" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" align="end" sideOffset={8} className="z-50">
          <Popover.Popup className="panel pop flex max-h-[min(70dvh,560px)] w-88 max-w-[94vw] origin-(--transform-origin) flex-col overflow-hidden text-[13px] outline-none">
            <Popover.Title className="sr-only">More about this run</Popover.Title>
            <Scroll className="flex-1 [&_section:first-child]:border-t-0">
              <div className="p-4 xl:hidden">
                <Nearby />
              </div>
              <SlowPath />
              <Totals />
              <Section title="How this is worked out">
            <p className="text-xs leading-4.5 text-muted-foreground">
              The run is simulated in steps of 0.1 seconds with average traffic,
              so read it as the shape of a failure and not a forecast.
              Capacities are assumptions until you set them. Response times are
              estimates: each component works on capacity × time per request at
              once, and components are slow independently of each other. Waiting
              only adds time where there is a waiting line.
              {run.looped && " Work that goes round a loop arrives one step later."}
            </p>
              </Section>
            </Scroll>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
