"use client";

import "../run.css";
import type { ReactNode } from "react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { sendersIn } from "@/lib/simulation/graph";
import { clock, perSecond } from "@/lib/simulation/recording";
import { SECONDS } from "@/lib/simulation/run-settings";
import { useClimb, useRun } from "../run-provider";
import { Amount } from "./amount";
import { lostIn, PlayButton, Scrubber } from "./timeline";
import { Traffic } from "./traffic";

// Where in the run it is, what is sent and lost at that moment, and how the
// traffic changes, which is the shape of the timeline below.
function Now() {
  const second = useRun((s) => s.second);
  const totals = useRun((s) => s.run.frames[s.second - 1]);
  const lost = totals ? lostIn(totals) : 0;
  return (
    <div className="flex h-6 items-center gap-1.5 whitespace-nowrap">
      <span className="font-semibold">{clock(second)}</span>
      <span className="text-muted-foreground">of {clock(SECONDS)}</span>
      {totals && (
        <span className="ml-2 flex gap-2.5 text-xs text-muted-foreground @max-sm:hidden">
          <span>{perSecond(totals.totals.generated)} now</span>
          {lost >= 0.5 && <span className="font-medium text-(--hot)">{perSecond(lost)} lost</span>}
        </span>
      )}
      <span className="ml-auto max-md:hidden">
        <Traffic />
      </span>
    </div>
  );
}

// What floats above it has to know how tall it is, which changes with what it says.
function sayHeight(player: HTMLElement) {
  const around = player.parentElement!;
  const sizes = new ResizeObserver(() =>
    around.style.setProperty("--player", `${player.offsetHeight}px`),
  );
  sizes.observe(player);
  return () => {
    sizes.disconnect();
    around.style.removeProperty("--player");
  };
}

// The run as something to play, where the tools are while designing. The time
// is on the left and the traffic on the right. `children` go above both.
export function Player({ compare = true, children }: { compare?: boolean; children?: ReactNode }) {
  const running = useTopologyStore((s) => s.running);
  const { climb } = useClimb();
  const sent = useRun((s) => sendersIn(s.graph).length > 0);
  if (!running) return null;
  return (
    <section ref={sayHeight} aria-label="Run" className="player panel absolute z-20 text-sm">
      {children}
      <div className="flex items-start gap-3 px-3 pt-1.5 pb-2 sm:gap-4">
        <span className="self-center">
          <PlayButton />
        </span>
        <div className="@container min-w-0 flex-1">
          <Now />
          <Scrubber compare={compare} />
        </div>
        {!climb && sent && <Amount className="w-62 shrink-0 border-l pl-4 max-lg:w-52 max-md:hidden" />}
        <span className="self-center md:hidden">
          <Traffic tall />
        </span>
      </div>
    </section>
  );
}
