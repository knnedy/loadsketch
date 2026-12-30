"use client";

import { useState } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Undo2, X } from "lucide-react";
import { Scroll } from "@/components/scroll";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useClimb, useComparison, useRun } from "../run-provider";
import { useCarryOn } from "../use-carry-on";
import { Answer } from "./answer";
import { EveryRequest, Method } from "./counts";
import { Headline } from "./headline";
import { Limits } from "./limits";
import { Moments, useMoments } from "./moments";
import { ReportDialog, ReportRow } from "./report";
import { Speed } from "./speed";
import { Totals, WholeRun } from "./totals";

const SHOWN = 3;
const footer =
  "flex h-11 shrink-0 items-center justify-center gap-1.5 border-t font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground";

// What someone changed, above what came of it.
function Changes() {
  const comparison = useComparison();
  const [all, setAll] = useState(false);
  if (!comparison) return null;
  const { changes } = comparison;
  const more = changes.length - SHOWN;
  return (
    <div className="px-4 pt-4">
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

const tab =
  "press relative flex h-8 flex-auto items-center justify-center gap-1.5 rounded-lg px-2 font-medium whitespace-nowrap text-muted-foreground hover:text-foreground data-active:text-foreground";

// What came of it, how fast it was and how it went. One at a time, under the
// same answer.
function Views() {
  const growth = useRun((s) => s.findings.growth);
  const { moments, loose } = useMoments();
  const carryOn = useCarryOn();
  // Adding copies is only understood in the order it happens.
  const [view, setView] = useState(growth ? "happened" : "result");
  const count = moments.filter(({ tone }) => tone === "hot" || tone === "warm").length + loose.length;
  return (
    <Tabs.Root value={view} onValueChange={setView} className="flex min-h-0 flex-1 flex-col">
      <Tabs.List activateOnFocus aria-label="Results" className="relative mx-3 mb-2 flex shrink-0 rounded-lg bg-(--slot) p-0.5">
        <Tabs.Indicator className="absolute top-0.5 left-0 h-8 w-(--active-tab-width) translate-x-(--active-tab-left) rounded-lg bg-(--slot-on) shadow-knob transition-[translate,width] duration-(--quick) ease-(--out) motion-reduce:transition-none" />
        <Tabs.Tab value="result" className={tab}>Result</Tabs.Tab>
        <Tabs.Tab value="speed" className={tab}>
          Speed
          {carryOn && (
            <span className="size-1.5 rounded-full bg-primary">
              <span className="sr-only">with a suggestion</span>
            </span>
          )}
        </Tabs.Tab>
        <Tabs.Tab value="happened" className={tab}>
          What happened
          {count > 0 && <span className="text-xs font-normal text-muted-foreground">{count}</span>}
        </Tabs.Tab>
      </Tabs.List>
      <Scroll key={view} className="flex-1">
        <Tabs.Panel value="result" className="outline-none">
          <WholeRun />
          <Changes />
          <Totals />
          <div className="mt-4">
            <EveryRequest />
            <Method />
            <ReportRow />
          </div>
        </Tabs.Panel>
        <Tabs.Panel value="speed" className="outline-none">
          <Speed carryOn={carryOn} />
        </Tabs.Panel>
        <Tabs.Panel value="happened" className="outline-none">
          <Moments />
        </Tabs.Panel>
      </Scroll>
    </Tabs.Root>
  );
}

// What happened, in one line until someone wants all of it.
export function ResultCard() {
  const running = useTopologyStore((s) => s.running);
  const showRun = useTopologyStore((s) => s.showRun);
  const done = useRun((s) => s.run.summary !== null);
  const { toggleResults } = useDiagram();
  const { climb } = useClimb();
  const leaveLimit = useRun((s) => s.leaveLimit);
  if (!running) return null;
  if (!showRun) return <Headline />;
  return (
    <section
      aria-label="Results"
      className="panel absolute top-3 left-3 z-20 flex max-h-[calc(100%-6.5rem)] w-88 max-sm:max-h-[calc(100%-13rem)] max-w-[calc(100%-1.5rem)] flex-col overflow-hidden text-sm">
      <div className="shrink-0 px-4 pt-4 pb-3.5">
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
      {done && !climb && <Views />}
      <ReportDialog />
    </section>
  );
}
