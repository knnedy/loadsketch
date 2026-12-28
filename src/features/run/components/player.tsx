"use client";

import "../run.css";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { clock } from "@/lib/simulation/recording";
import { SECONDS } from "@/lib/simulation/run-settings";
import { useClimb, useRun } from "../run-provider";
import { SPEEDS } from "../store/run-store";
import { Amount } from "./amount";
import { PlayButton, Scrubber } from "./timeline";
import { Traffic } from "./traffic";

function Speed() {
  const speed = useRun((s) => s.speed);
  const setSpeed = useRun((s) => s.setSpeed);
  const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
  return (
    <button
      type="button"
      aria-label={`Speed ${speed}×`}
      title={`Speed. Click for ${next}×`}
      onClick={() => setSpeed(next)}
      className="press h-9 w-10 shrink-0 rounded-lg font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground max-sm:hidden">
      {speed}×
    </button>
  );
}

// The run as something to play, where the tools are while designing.
export function Player({ compare = true }: { compare?: boolean }) {
  const running = useTopologyStore((s) => s.running);
  const second = useRun((s) => s.second);
  const { climb } = useClimb();
  if (!running) return null;
  return (
    <section aria-label="Run" className="player panel absolute z-20 flex h-15 items-center gap-3 pr-2 pl-3 text-sm">
      <PlayButton />
      <span className="w-8 shrink-0 text-right font-semibold">{clock(second)}</span>
      <Scrubber compare={compare} />
      <span className="shrink-0 text-muted-foreground max-xl:hidden">{clock(SECONDS)}</span>
      <span aria-hidden className="h-5 w-px shrink-0 bg-border max-xl:hidden" />
      <span className="flex shrink-0 items-center">
        {!climb && <Speed />}
        {!climb && <Amount />}
        <Traffic />
      </span>
    </section>
  );
}
