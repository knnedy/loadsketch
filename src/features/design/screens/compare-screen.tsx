"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { RunDock } from "../components/run-dock";
import { Stage } from "../components/stage";
import { conceptList } from "../concepts";
import { usePlayback } from "../use-playback";
import { spikeOf } from "./concept-screen";

const PICKS = [
  ["db", "Database"],
  ["api-1", "Server"],
  ["redis", "Cache"],
  ["lb", "Load balancer"],
  ["client", "Clients"],
];
const INSET = { top: 28, bottom: 64, left: 16, right: 16 };
const NOTHING = {};

export function CompareScreen() {
  const [pick, setPick] = useState("db");
  const [factor, setFactor] = useState(3);
  const profile = useMemo(() => spikeOf(factor), [factor]);
  const playback = usePlayback(NOTHING, profile);

  return (
    <main className="mx-auto max-w-[1480px] px-4 pt-8 pb-32 sm:px-6 sm:pt-18">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-[clamp(1.9rem,3vw,2.6rem)] leading-[1.02] font-medium tracking-[-0.035em]">
          The same moment, drawn three ways
        </h1>
        <div role="group" aria-label="Component" className="flex flex-wrap gap-1">
          {PICKS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={pick === id}
              onClick={() => setPick(id)}
              className="press h-9 rounded-lg px-3 text-[13.5px] text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:font-medium aria-pressed:text-foreground">
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {conceptList.map((concept) => (
          <article key={concept.id}>
            <div
              data-concept={concept.id}
              className="concept relative h-[400px] overflow-hidden rounded-[20px]">
              <Stage
                concept={concept}
                graph={playback.graph}
                frame={playback.frame}
                moving={playback.playing}
                focus={pick}
                inset={INSET}
                only
              />
            </div>
            <div className="px-1">
              <div className="mt-4 flex items-baseline justify-between">
                <h2 className="text-lg font-medium tracking-tight">
                  {concept.name}
                </h2>
                <Link
                  href={`/design2/${concept.id}`}
                  className="press rounded-md text-[13.5px] font-medium underline decoration-[var(--edge)] underline-offset-4 hover:decoration-current">
                  Open the full system
                </Link>
              </div>
              <p className="mt-1.5 text-[14.5px] leading-6">{concept.idea}</p>
              <p className="mt-3 text-[13.5px] leading-5.5 text-muted-foreground">
                <b className="font-medium text-foreground">Good at:</b>{" "}
                {concept.strengths}
              </p>
              <p className="mt-2 text-[13.5px] leading-5.5 text-muted-foreground">
                <b className="font-medium text-foreground">Weak at:</b>{" "}
                {concept.weakness}
              </p>
            </div>
          </article>
        ))}
      </div>
      <div className="fixed bottom-4 left-1/2 z-20 w-[min(860px,calc(100%-1.5rem))] -translate-x-1/2">
        <RunDock playback={playback} factor={factor} onFactor={setFactor} />
      </div>
    </main>
  );
}
