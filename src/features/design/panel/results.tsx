"use client";

import { ArrowRight, X } from "lucide-react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { formatLatency } from "@/lib/simulation/latency-display";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { Tile } from "../canvas/part-node";
import type { Note } from "../findings";
import { isPart, lookOf } from "../kinds";
import { clock } from "../recording";
import { Scroll } from "../scroll";
import { useWorkspace } from "../use-workspace";
import {
  ClosePanel,
  Disclosure,
  Figures,
  primary,
  secondary,
  Section,
} from "./controls";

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

// The largest text on the page. The close button sits beside it.
const title =
  "pr-8 text-xl leading-6.5 font-semibold tracking-[-0.02em] text-balance";

function Headline() {
  const { findings, readiness, run, fix, bringBack, goTo } = useWorkspace();
  const { problem } = findings;
  const blocked = readiness.issues.filter((issue) => issue.severity === "error");

  if (!run.summary) {
    return (
      <div className="px-4 pt-4 pb-5 max-lg:pt-6">
        <h2 className={title}>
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

  return (
    <div className="px-4 pt-4 pb-5 max-lg:pt-6">
      <h2 aria-live="polite" className={title}>
        {problem?.title ?? "Everything keeps up"}
      </h2>
      <p className="mt-2 text-[13px] leading-5 text-pretty text-muted-foreground">
        {problem?.why ?? "Every request was answered or safely queued. Try a bigger spike, or take something down."}
      </p>
      {problem && (
        <div className="mt-4 flex gap-2">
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
  const node = useTopologyStore((s) => s.nodes.find((n) => n.id === note.target.id));
  const look = node && isPart(node) ? lookOf(node.data) : null;
  return (
    <li>
      <button
        type="button"
        onClick={() => goTo(note.target, note.second)}
        className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-(--hover)">
        <span className="relative">
          {look ? (
            <Tile icon={look.icon} kind={look.kind} size={30} />
          ) : (
            <span className="grid size-7.5 place-items-center rounded-[28%] bg-(--track) text-muted-foreground">
              <ArrowRight aria-hidden className="size-4" />
            </span>
          )}
          <span
            aria-hidden
            className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-background"
            style={{ background: `var(--${note.tone}-fill)` }}
          />
        </span>
        <span className="min-w-0 flex-1 leading-4.5">
          <span className="block truncate font-medium">{note.name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {note.text}
          </span>
        </span>
        <span className="text-xs text-muted-foreground">{clock(note.second)}</span>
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
              className="grid h-7 w-full grid-cols-[6.5rem_1fr_3rem] items-center gap-3 rounded-lg px-2 text-left hover:bg-(--hover)">
              <span className="truncate">{names.get(hop.id)}</span>
              <span
                className="h-2 min-w-0.5 rounded-r-sm bg-(--answered)"
                style={{ width: `${(hop.ownMs / longest) * 100}%` }}
              />
              <span className={`text-right ${hop.ownMs === longest ? "font-semibold" : "text-muted-foreground"}`}>
                {formatLatency(hop.ownMs)}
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
              <dt className="text-muted-foreground">99% within (p99)</dt>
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
      <span className="absolute top-3 right-2.5 z-10">
        <ClosePanel />
      </span>
      <Scroll className="flex-1 text-[13px]">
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
                { name: "Slowest 1% (p99)", value: p99 ? formatLatency(p99) : "–" },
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
      </Scroll>
    </>
  );
}
