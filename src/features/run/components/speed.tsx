"use client";

import { Figures, secondary } from "@/components/controls";
import type { CarryOn } from "@/lib/simulation/carry-on";
import { formatLatency } from "@/lib/simulation/latency-display";
import { clock } from "@/lib/simulation/recording";
import { slownessOf, waitOf } from "@/lib/simulation/slowness";
import type { LatencyHop } from "@/lib/simulation/summary";
import { useReadOnly, useRun } from "../run-provider";
import { useCarryOnWithout } from "../use-carry-on";
import { useGoTo } from "../use-run-actions";
import { useAnswer } from "./answer";
import { Place } from "./place";

// Shorter than this, waiting would be a sliver nobody can see.
const VISIBLE_WAIT = 0.05;

// Each step starts where the one before it ends, so together they are the whole
// answer. Work is solid, and waiting for a turn is the lighter end.
function Bar({ hop, before, total, lead }: { hop: LatencyHop; before: number; total: number; lead: boolean }) {
  const ink = lead ? "bg-(--answered)" : "bg-(--field)";
  const wait = waitOf(hop) / hop.ownMs;
  return (
    <span className="mt-1.5 block h-1.5 rounded-full bg-(--track)">
      <span className="flex h-full min-w-1.5 gap-0.5" style={{ width: `${(hop.ownMs / total) * 100}%`, marginLeft: `min(${(before / total) * 100}%, 100% - 0.375rem)` }}>
        <span className={`h-full min-w-1 flex-1 rounded-full ${ink}`} />
        {wait >= VISIBLE_WAIT && (
          <span className={`h-full shrink-0 rounded-full opacity-45 ${ink}`} style={{ width: `${Math.min(0.95, wait) * 100}%` }} />
        )}
      </span>
    </span>
  );
}

// What to do about a call that is slow by itself, where more room is no help.
function Suggestion({ found }: { found: CarryOn }) {
  const names = useRun((s) => s.names);
  const readOnly = useReadOnly();
  const carryOnWithout = useCarryOnWithout();
  const [from, to] = [names.get(found.from), names.get(found.to)];
  return (
    <div className="mt-4">
      <p className="leading-5 text-pretty text-muted-foreground">
        If nobody needs its answer right away, {from} can carry on without it. The slowest 1% then takes{" "}
        <span className="font-semibold text-foreground">{formatLatency(found.after)}</span>, not {formatLatency(found.before)}, but
        nobody is told when {to} fails.
      </p>
      {!readOnly && (
        <button type="button" onClick={() => carryOnWithout(found)} className={`${secondary} mt-2.5`}>
          Don’t wait for {to}
        </button>
      )}
    </div>
  );
}

// How long answers take, which step takes the longest, and what would help.
export function Speed({ carryOn }: { carryOn: CarryOn | null }) {
  const latency = useRun((s) => s.run.summary?.latency);
  const names = useRun((s) => s.names);
  const goTo = useGoTo();
  const said = useAnswer().why;
  const slowness = slownessOf(latency);
  if (!latency || !slowness) {
    return <p className="px-4 pt-2 pb-4 leading-5 text-pretty text-muted-foreground">Nothing was answered, so there is nothing to time.</p>;
  }
  const { slowest, why } = slowness;
  const { path, peak } = latency;
  const total = path.reduce((sum, hop) => sum + hop.ownMs, 0);
  const waits = path.some((hop) => waitOf(hop) / hop.ownMs >= VISIBLE_WAIT);
  return (
    <div className="px-4 pt-2 pb-4">
      <Figures
        items={[
          { name: "half within", value: formatLatency(latency.p50) },
          { name: "95% within", value: formatLatency(latency.p95) },
          { name: "99% within", value: formatLatency(latency.p99) },
        ]}
      />
      {/* Unless the answer above says it already. */}
      {!said.includes(why) && <p className="mt-3 leading-5 text-pretty text-muted-foreground">
        <span className="font-medium text-foreground">
          {names.get(slowest.id)} {path.length > 1 ? "takes the longest" : "takes all of it"}.
        </span>{" "}
        {why}
      </p>}
      <ul className="-mx-2 mt-2">
        {path.map((hop, i) => (
          <li key={hop.id}>
            <Place
              id={hop.id}
              name={names.get(hop.id) ?? ""}
              value={<span className={hop === slowest ? "font-semibold" : "text-muted-foreground"}>{formatLatency(hop.ownMs)}</span>}
              onOpen={() => goTo({ kind: "node", id: hop.id }, peak.at)}>
              <Bar
                hop={hop}
                before={path.slice(0, i).reduce((sum, each) => sum + each.ownMs, 0)}
                total={total}
                lead={hop === slowest}
              />
            </Place>
          </li>
        ))}
      </ul>
      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm leading-4.5 text-muted-foreground">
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
        <span>Estimated for {clock(peak.at)}, when it is slowest</span>
      </p>
      {carryOn && <Suggestion found={carryOn} />}
    </div>
  );
}
