"use client";

import type { Goal } from "@/lib/simulation/goal";
import { goalTime, partsOf } from "@/lib/simulation/goal-text";
import { resultOf, useComparison, useGoal, useRun } from "../run-provider";
import { useFigures } from "./totals";

// All requests side by side, and how far the ones in time have to come.
function Parts({ parts, goal, before }: { parts: Partial<ReturnType<typeof partsOf>>; goal?: Goal; before?: string }) {
  const { inTime, late, lost } = parts;
  const part = "h-full transition-[width] duration-(--slow) ease-(--out) motion-reduce:transition-none";
  return (
    <div aria-hidden className={`relative h-2.5 ${goal ? "mt-6" : "mt-1"}`}>
      <div className="flex h-full overflow-hidden rounded-full bg-(--track)">
        <span className={`${part} bg-(--answered)`} style={{ width: inTime }} />
        <span className={`${part} bg-(--warm-fill)`} style={{ width: late }} />
        <span className={`${part} bg-(--hot-fill)`} style={{ width: lost }} />
      </div>
      {before && <span className="absolute -inset-y-1 border-l-[1.5px] border-dashed border-foreground" style={{ left: before }} />}
      {goal && (
        <>
          <span
            className="absolute -top-5 -translate-x-full pr-px text-tiny leading-4 text-muted-foreground transition-[left] duration-(--slow) ease-(--out) motion-reduce:transition-none"
            style={{ left: `calc(${goal.percent}% + 2px)` }}>
            goal
          </span>
          <span
            className="absolute -inset-y-1 w-0.75 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card transition-[left] duration-(--slow) ease-(--out) motion-reduce:transition-none"
            style={{ left: `${goal.percent}%` }}
          />
        </>
      )}
    </div>
  );
}

function Legend() {
  const figures = useFigures();
  return (
    <ul aria-label="The whole run" className="mt-3 flex justify-between gap-3">
      {figures.map(({ name, sign, now, hot }) => (
        <li key={name}>
          <span className={`block text-xl leading-6 font-semibold ${hot ? "text-(--hot)" : ""}`}>{now}</span>
          <span className="flex items-center gap-1.5 text-sm leading-4 whitespace-nowrap text-muted-foreground">
            {sign && <span aria-hidden className="size-2 rounded-xs" style={{ background: sign }} />}
            {name}
          </span>
        </li>
      ))}
    </ul>
  );
}

// What the design has to do, and how near it is.
export function GoalPart() {
  const found = useGoal();
  const setGoal = useRun((s) => s.setGoal);
  const compared = useComparison();
  if (!found) return null;
  const then = compared && resultOf(compared.before.run, found.goal);
  return (
    <section aria-label="Your goal" className="px-4 pt-1.5">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">Your goal</h3>
        <button
          type="button"
          onClick={() => setGoal(null)}
          className="press -mr-2 h-6 rounded-sm px-2 text-xs text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          Remove
        </button>
      </div>
      <p className="mt-0.5 text-base">
        {found.goal.percent}% answered within {goalTime(found.goal.ms)}
      </p>
      <Parts parts={partsOf(found.result)} goal={found.goal} before={then ? partsOf(then).inTime : undefined} />
      {!compared && <Legend />}
    </section>
  );
}

// Without a goal: who got an answer.
export function WholeRun() {
  const { answered } = useRun((s) => s.findings);
  const compared = useComparison();
  const some = useFigures().length > 0;
  if (!some) return null;
  return (
    <section aria-label="The whole run" className="px-4 pt-1.5">
      <Parts
        parts={{ inTime: `${answered * 100}%`, lost: `${(1 - answered) * 100}%` }}
        before={compared ? `${compared.before.answered * 100}%` : undefined}
      />
      {!compared && <Legend />}
    </section>
  );
}
