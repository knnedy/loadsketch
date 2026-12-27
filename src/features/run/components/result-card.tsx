"use client";

import { useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { Scroll } from "@/components/scroll";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useRun } from "../run-provider";
import { Answer, Sign, useAnswer } from "./answer";
import { Details } from "./details";
import { Totals } from "./totals";

// What happened, in one card. Closed, it keeps only the headline.
export function ResultCard() {
  const running = useTopologyStore((s) => s.running);
  const showRun = useTopologyStore((s) => s.showRun);
  const done = useRun((s) => s.run.summary !== null);
  const { toggleResults } = useDiagram();
  const { tone, title } = useAnswer();
  const [more, setMore] = useState(false);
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
      className="panel absolute top-3 left-3 z-20 flex max-h-[calc(100%-6.5rem)] w-75 max-w-[calc(100%-1.5rem)] flex-col overflow-hidden text-[13px]">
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
      {done && (
        <>
          <Totals />
          {more && (
            <Scroll className="flex-1 border-t [&_section:first-child]:border-t-0">
              <Details />
            </Scroll>
          )}
          <button
            type="button"
            aria-expanded={more}
            onClick={() => setMore(!more)}
            className="flex h-10 shrink-0 items-center justify-center gap-1.5 border-t font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground">
            {more ? "Less" : "More"}
            <ChevronDown className={`size-3.5 ${more ? "rotate-180" : ""}`} />
          </button>
        </>
      )}
    </section>
  );
}
