"use client";

import "../run.css";
import { useLayoutEffect, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { primary, secondary } from "@/components/buttons";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { goalTime } from "@/lib/simulation/goal-text";
import { useClimb, useGoal, useRun } from "../run-provider";
import { NextStep, Sign, useAnswer } from "./answer";
import { useFigures } from "./totals";

const action = "relative h-9 shrink-0 whitespace-nowrap";

// The rest of it is in the results themselves.
const firstSentence = (text: string) => text.split(/(?<=\.) /)[0];

// The results in one line above the design: what broke, what it cost and what
// to do. All of it opens the rest, except its buttons.
export function Headline() {
  const { early, tone, title, figure, why, next, other } = useAnswer();
  const { toggleResults } = useDiagram();
  const { climb } = useClimb();
  const leaveLimit = useRun((s) => s.leaveLimit);
  const done = useRun((s) => s.run.summary !== null);
  // Without results there is only this to do, so a phone shows it too.
  const stuck = useRun((s) => !s.readiness.canRun);
  const goal = useGoal()?.goal;
  const all = useFigures();
  // With a goal there is one figure that counts, which takes the place of two.
  const figures = goal
    ? all.slice(0, 1).map((each) => ({ ...each, name: `within ${goalTime(goal.ms)}, goal ${goal.percent}%` }))
    : all.slice(0, 2);
  const bar = useRef<HTMLElement>(null);
  const adjusting = useRun((s) => s.adjusting);
  // While traffic is dragged it only ever gets wider, so nothing jumps about.
  useLayoutEffect(() => {
    if (!bar.current) return;
    bar.current.style.minWidth = adjusting ? `${bar.current.offsetWidth}px` : "";
  });
  return (
    <div className="headline @container pointer-events-none absolute top-3 left-3 z-20">
      <section
        ref={bar}
        aria-label="Results"
        className="panel headline-bar pointer-events-auto relative flex w-fit max-w-full items-center gap-2.5 py-2 pr-2 pl-3.5">
        <button
          type="button"
          aria-label="Open the results"
          aria-expanded={false}
          onClick={toggleResults}
          className="absolute inset-0 rounded-[inherit] hover:bg-(--hover)"
        />
        <Sign tone={tone} />
        <div className="min-w-0 @2xl:max-w-88">
          <h2 aria-live="polite" className="truncate text-sm font-semibold">
            {adjusting ? title.replace(/ at \d+:\d\d$/, "") : title}
            {figure && <span className="@4xl:hidden">: {figure}</span>}
          </h2>
          <p role="status" title={why} className="truncate text-xs text-muted-foreground @max-lg:sr-only">
            {firstSentence(why)}
          </p>
        </div>
        {done && !climb && !early && figures.length > 0 && (
          <dl className="ml-1.5 flex shrink-0 gap-4 border-l pl-4 @max-4xl:hidden">
            {figures.map(({ name, now, was, hot }) => (
              <div key={name} className="flex flex-col-reverse">
                <dt className="text-xs text-muted-foreground">{name}</dt>
                <dd className={`text-sm font-semibold whitespace-nowrap ${hot ? "text-(--hot)" : ""}`}>
                  {was && was !== now && (
                    <span className="font-normal text-muted-foreground">
                      <span className="sr-only">before </span>
                      {was} <span aria-hidden>→</span><span className="sr-only">, now</span>{" "}
                    </span>
                  )}
                  {now}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {(next || other || climb) && (
          <div className={`ml-1.5 flex shrink-0 gap-2 ${stuck ? "" : "@max-lg:hidden"}`}>
            {next && <NextStep step={next} className={`${primary} ${action}`} />}
            {other && (
              <button type="button" onClick={other.run} className={`${secondary} ${action} ${next ? "@max-3xl:hidden" : ""}`}>
                {other.label}
              </button>
            )}
            {climb && (
              <button type="button" onClick={leaveLimit} className={`${secondary} ${action} @max-3xl:hidden`}>
                Back to my traffic
              </button>
            )}
          </div>
        )}
        <ChevronDown aria-hidden className="mr-1.5 ml-auto size-4 shrink-0 text-muted-foreground" />
      </section>
    </div>
  );
}
