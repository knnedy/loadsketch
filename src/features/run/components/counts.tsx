"use client";

import { ArrowUpRight } from "lucide-react";
import { Disclosure } from "@/components/controls";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { useRun } from "../run-provider";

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

export function EveryRequest() {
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

export function Method() {
  const looped = useRun((s) => s.run.looped);
  return (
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
  );
}
