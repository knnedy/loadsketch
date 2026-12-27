"use client";

import { useState } from "react";
import { ChevronDown, Undo2, X } from "lucide-react";
import { Scroll } from "@/components/scroll";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useClimb, useComparison, useRun } from "../run-provider";
import { Answer, Sign, useAnswer } from "./answer";
import { Details } from "./details";
import { Limits } from "./limits";
import { useNearby } from "./nearby";
import { Story } from "./story";
import { Totals } from "./totals";

const SHOWN = 3;
const footer =
  "flex h-10 shrink-0 items-center justify-center gap-1.5 border-t font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground";

// Opened under everything else, so it may be out of sight.
function showDetails(details: HTMLElement | null) {
  const view = details?.closest(".scroll-view");
  if (!details || !view) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  view.scrollBy({
    top: details.getBoundingClientRect().top - view.getBoundingClientRect().top,
    behavior: calm ? "auto" : "smooth",
  });
}

// What someone changed, above what came of it.
function Changes() {
  const comparison = useComparison();
  const [all, setAll] = useState(false);
  if (!comparison) return null;
  const { changes } = comparison;
  const more = changes.length - SHOWN;
  return (
    <div className="shrink-0 border-t px-4 pt-3">
      <h3 className="font-medium">You changed</h3>
      <Scroll className="mt-1 max-h-36">
        <ul className="space-y-1 leading-5">
          {(all ? changes : changes.slice(0, SHOWN)).map(({ subject, text }) => (
            <li key={`${subject} ${text}`} className="wrap-anywhere text-muted-foreground">
              <span className="text-foreground">{subject}</span> {text}
            </li>
          ))}
        </ul>
      </Scroll>
      {more > 0 && (
        <button type="button" onClick={() => setAll(!all)} className="press mt-1.5 font-medium text-primary">
          {all ? "Show fewer" : `Show ${more} more`}
        </button>
      )}
    </div>
  );
}

// What happened, in one card. Closed, it keeps only the headline.
export function ResultCard() {
  const running = useTopologyStore((s) => s.running);
  const showRun = useTopologyStore((s) => s.showRun);
  const done = useRun((s) => s.run.summary !== null);
  const { toggleResults } = useDiagram();
  const { tone, title } = useAnswer();
  const [more, setMore] = useState(false);
  const { count } = useNearby();
  const { climb } = useClimb();
  const leaveLimit = useRun((s) => s.leaveLimit);
  if (!running) return null;
  if (!showRun) {
    return (
      <button
        type="button"
        aria-label={`Open the results: ${title}`}
        onClick={toggleResults}
        className="panel press absolute top-3 left-3 z-20 flex h-10 max-w-[calc(100%-1.5rem)] items-center gap-2 pr-3.5 pl-3 text-[13px] font-medium hover:bg-(--raised)">
        <Sign tone={tone} />
        <span className="truncate">{title}</span>
      </button>
    );
  }
  return (
    <section
      aria-label="Results"
      className="panel absolute top-3 left-3 z-20 flex max-h-[calc(100%-6.5rem)] w-88 max-w-[calc(100%-1.5rem)] flex-col overflow-hidden text-sm">
      <div className="shrink-0 p-4">
        <Answer />
      </div>
      <button
        type="button"
        aria-label="Close the results"
        title="Close"
        onClick={toggleResults}
        className="press absolute top-2 right-2 grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground">
        <X className="size-4" />
      </button>
      {climb && (
        <>
          <Scroll className="flex-1">
            <Limits />
          </Scroll>
          <button type="button" onClick={leaveLimit} className={footer}>
            <Undo2 className="size-3.5" />
            Back to my traffic
          </button>
        </>
      )}
      {done && !climb && (
        <>
          <Scroll className="flex-1">
            <Story />
            <Changes />
            <Totals />
            {more && (
              <div ref={showDetails}>
                <Details />
              </div>
            )}
          </Scroll>
          <button
            type="button"
            aria-expanded={more}
            onClick={() => setMore(!more)}
            className={footer}>
            {more ? "Less" : "More"}
            {!more && count > 0 && (
              <span className="font-normal">· {count} {count === 1 ? "thing" : "things"} to look at</span>
            )}
            <ChevronDown className={`size-3.5 ${more ? "rotate-180" : ""}`} />
          </button>
        </>
      )}
    </section>
  );
}
