"use client";

import { formatRateCompact } from "@/lib/simulation/capacity";
import { formatLatency } from "@/lib/simulation/latency-display";
import { partsOf } from "@/lib/simulation/goal-text";
import { resultOf, useComparison, useGoal, useRun } from "../run-provider";

const percent = (share: number) =>
  `${share < 1 ? Math.min(99.9, Math.floor(share * 1000) / 10) : 100}%`;

const whole = (value: number) => formatRateCompact(Math.round(value));

interface Figure {
  name: string;
  sign?: string;
  now: string;
  was?: string;
  hot?: boolean;
}

// The whole run in three figures. The first two also name the colours. After a
// change there are the same figures from before it.
export function useFigures(): Figure[] {
  const { answered, lost } = useRun((s) => s.findings);
  const summary = useRun((s) => s.run.summary);
  const before = useComparison()?.before;
  const goal = useGoal();
  // Without any requests there is nothing to count.
  if (!summary?.generated) return [];
  if (goal) {
    const now = partsOf(goal.result);
    const then = before && resultOf(before.run, goal.goal);
    const was = then ? partsOf(then) : undefined;
    const { verdict } = goal.result;
    return [
      { name: "in time", sign: "var(--answered)", now: now.inTime, was: was?.inTime, hot: verdict === "missed" },
      { name: "too late", sign: "var(--warm-fill)", now: now.late, was: was?.late },
      { name: "lost", sign: "var(--hot-fill)", now: now.lost, was: was?.lost },
    ];
  }
  const slowest = (latency?: { p99: number } | null) => (latency ? formatLatency(latency.p99) : "–");
  return [
    { name: "answered", sign: "var(--answered)", now: percent(answered), was: before && percent(before.answered) },
    { name: "lost", sign: "var(--hot-fill)", now: whole(lost), was: before && whole(before.lost), hot: lost >= 1 },
    { name: "slowest 1%", now: slowest(summary.latency), was: before && slowest(before.run.summary?.latency) },
  ].filter(({ now, was }) => now !== "–" || (was && was !== "–"));
}

export function Totals() {
  const items = useFigures();
  const compared = useComparison();
  if (!items.length) return null;
  if (compared) {
    return (
      <table className="mx-4 my-3 w-[calc(100%-2rem)] text-right">
        <caption className="sr-only">The whole run, before and after the change</caption>
        <thead className="text-sm leading-4 text-muted-foreground">
          <tr>
            <td />
            <th scope="col" className="pb-1 font-normal">
              {/* The same dashed line as on the player. */}
              <span aria-hidden className="mr-1.5 inline-block w-3 border-t-[1.5px] border-dashed border-foreground align-middle" />
              Before
            </th>
            <th scope="col" className="pb-1 font-medium text-foreground">Now</th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ name, sign, now, was, hot }) => (
            <tr key={name}>
              <th scope="row" className="py-0.5 text-left font-normal text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  {sign && <span aria-hidden className="size-2 rounded-xs" style={{ background: sign }} />}
                  <span className="first-letter:uppercase">{name}</span>
                </span>
              </th>
              <td className="py-0.5">{was}</td>
              <td className={`py-0.5 text-xl leading-6 font-semibold ${hot ? "text-(--hot)" : ""}`}>{now}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  return (
    <ul aria-label="The whole run" className="flex shrink-0 gap-5 border-t px-4 py-3">
      {items.map(({ name, sign, now, hot }) => (
        <li key={name}>
          <span className={`block text-xl leading-6 font-semibold ${hot ? "text-(--hot)" : ""}`}>
            {now}
          </span>
          <span className="flex items-center gap-1.5 text-sm leading-4 whitespace-nowrap text-muted-foreground">
            {sign && <span aria-hidden className="size-2 rounded-xs" style={{ background: sign }} />}
            {name}
          </span>
        </li>
      ))}
    </ul>
  );
}
