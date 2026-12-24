"use client";

import { Check, ChevronRight, CircleAlert, TriangleAlert, X } from "lucide-react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { formatLatency } from "@/lib/simulation/latency-display";
import type { Note } from "../findings";
import { clock } from "../recording";
import { useWorkspace } from "../use-workspace";
import { Disclosure, Figures, primary, secondary, Section } from "./controls";

export const percent = (share: number) =>
  `${share < 1 ? Math.min(99.9, Math.floor(share * 1000) / 10) : 100}%`;

// What the last fix did, with a way back.
export function Message() {
  const { message, undo, dismiss } = useWorkspace();
  if (!message) return null;
  return (
    <div role="status" className="enter mx-4 mb-4 flex gap-2 rounded-[10px] bg-(--ok-tint) p-3 text-[13px] leading-4.5">
      <p className="flex-1">{message}</p>
      <button type="button" onClick={undo} className="press self-start font-semibold hover:underline">
        Undo
      </button>
      <button type="button" aria-label="Dismiss" onClick={dismiss} className="press self-start">
        <X className="size-4" />
      </button>
    </div>
  );
}

function Headline() {
  const { findings, readiness, run, fix, bringBack, goTo } = useWorkspace();
  const { problem } = findings;
  const blocked = readiness.issues.filter((issue) => issue.severity === "error");

  if (!run.summary) {
    return (
      <div className="px-4 pt-1 pb-4">
        <h2 className="flex gap-2 text-[15px] leading-5 font-semibold">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-(--warm)" />
          {blocked.length ? "This can't run yet" : "Nothing to run yet"}
        </h2>
        {!blocked.length && (
          <p className="mt-1.5 text-[13px] leading-4.5 text-muted-foreground">
            Results show up here once traffic reaches something.
          </p>
        )}
        {blocked.map((issue) => (
          <div key={issue.id} className="mt-1.5 text-[13px] leading-4.5 text-muted-foreground">
            <p>{issue.message}</p>
            {issue.nodeId && (
              <button
                type="button"
                onClick={() => goTo({ kind: "node", id: issue.nodeId! })}
                className={`${secondary} mt-3 text-foreground`}>
                Show me
              </button>
            )}
          </div>
        ))}
      </div>
    );
  }

  const Sign = problem ? TriangleAlert : Check;
  return (
    <div className="px-4 pt-1 pb-4">
      <h2 aria-live="polite" className="flex gap-2 text-[15px] leading-5 font-semibold text-balance">
        <Sign
          aria-hidden
          className="mt-0.5 size-4 shrink-0"
          style={{ color: problem ? "var(--hot)" : "var(--ok)" }}
        />
        {problem?.title ?? "Everything keeps up"}
      </h2>
      <p className="mt-1.5 text-[13px] leading-4.5 text-muted-foreground">
        {problem?.why ?? "Every request was answered or safely queued. Try a bigger spike, or take something down."}
      </p>
      {problem && (
        <div className="mt-3.5 flex gap-2">
          {(problem.cause === "full" || problem.cause === "timeout") && (
            <button type="button" onClick={() => fix(problem.id)} className={primary}>
              Find the right size
            </button>
          )}
          {problem.cause === "down" && (
            <button type="button" onClick={() => bringBack(problem.id)} className={primary}>
              Bring it back
            </button>
          )}
          <button
            type="button"
            onClick={() => goTo({ kind: "node", id: problem.id }, problem.second)}
            className={secondary}>
            Show me
          </button>
        </div>
      )}
    </div>
  );
}

function Row({ note }: { note: Note }) {
  const { goTo } = useWorkspace();
  return (
    <li>
      <button
        type="button"
        onClick={() => goTo(note.target, note.second)}
        className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-(--hover)">
        <span
          aria-hidden
          className="size-2 shrink-0 self-start rounded-full mt-1.5"
          style={{ background: `var(--${note.tone}-fill)` }}
        />
        <span className="min-w-0 flex-1 leading-4.5">
          <span className="block truncate font-medium">{note.name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {note.text}
          </span>
        </span>
        <span className="text-xs text-muted-foreground">{clock(note.second)}</span>
        <ChevronRight aria-hidden className="size-3.5 text-muted-foreground" />
      </button>
    </li>
  );
}

// Which components a slow request spends its time in.
function SlowPath() {
  const { run, names, goTo } = useWorkspace();
  const latency = run.summary?.latency;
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
  const { run } = useWorkspace();
  const { summary } = run;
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
    <Disclosure title="All the numbers">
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
              <dt className="text-muted-foreground">99% within</dt>
              <dd className="font-medium">{formatLatency(latency.p99)}</dd>
            </div>
          </>
        )}
      </dl>
    </Disclosure>
  );
}

export function Results() {
  const { findings, readiness, run, goTo } = useWorkspace();
  const { notes, answered, lost } = findings;
  const p99 = run.summary?.latency?.p99;
  const loose = readiness.issues.filter((issue) => issue.severity === "warning");
  return (
    <>
      <div className="flex h-12 shrink-0 items-center justify-between px-4 text-[13px]">
        <span className="font-semibold">Results</span>
        {run.summary && (
          <span className="text-xs text-muted-foreground">5 minute run</span>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain text-[13px]">
        <Headline />
        <Message />
        {run.summary && (
          <Section>
            <Figures
              items={[
                { name: "Answered", value: percent(answered) },
                {
                  name: "Lost",
                  value: formatRateCompact(lost),
                  tone: lost >= 1 ? "hot" : undefined,
                },
                { name: "Slowest 1%", value: p99 ? formatLatency(p99) : "–" },
              ]}
            />
          </Section>
        )}
        {notes.length > 0 && (
          <Section title="Also worth a look">
            <ul className="-mx-2">
              {notes.slice(0, 8).map((note) => (
                <Row key={`${note.target.id}${note.text}`} note={note} />
              ))}
            </ul>
          </Section>
        )}
        {loose.length > 0 && (
          <Section title="Not connected">
            <ul className="-mx-2">
              {loose.map((issue) => (
                <li key={issue.id}>
                  <button
                    type="button"
                    onClick={() => goTo({ kind: "node", id: issue.nodeId! })}
                    className="w-full rounded-lg px-2 py-1.5 text-left text-muted-foreground hover:bg-(--hover)">
                    {issue.message}
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <SlowPath />
        <Totals />
        {run.summary && (
          <Disclosure title="How this is worked out">
            <p className="text-xs leading-4.5 text-muted-foreground">
              The run is simulated in steps of 0.1 seconds with average traffic,
              so read it as the shape of a failure and not a forecast.
              Capacities are assumptions until you set them. Response times are
              estimates: each component works on capacity × time per request at
              once, and components are slow independently of each other. Waiting
              only adds time where there is a waiting line.
              {run.looped && " Work that goes round a loop arrives one step later."}
            </p>
          </Disclosure>
        )}
      </div>
    </>
  );
}
