"use client";

import type { ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { secondary } from "../panel/controls";
import { clock } from "@/lib/simulation/recording";
import { Scroll } from "../scroll";
import { usePlayback, useWorkspace } from "../use-workspace";
import { Answer, Sign, useAnswer } from "./answer";
import { Nearby } from "./nearby";
import { MiniTrack, PlayButton, Timeline } from "./timeline";

function Toggle({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  const { toggleRun } = useWorkspace();
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={toggleRun}
      className={`press grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground [&_svg]:size-4 ${className}`}>
      {children}
    </button>
  );
}

function Line() {
  const second = usePlayback((s) => s.second);
  const { tone, title, next } = useAnswer();
  return (
    <section aria-label="Run" className="flex h-13 shrink-0 items-center gap-3 border-t pr-2.5 pl-4 text-[13px]">
      <PlayButton />
      <span className="w-8 text-sm font-semibold">{clock(second)}</span>
      <span className="flex min-w-0 items-center gap-2">
        <Sign tone={tone} />
        <span className="truncate font-medium">{title}</span>
      </span>
      {next && (
        <button type="button" onClick={next.run} className={`${secondary} h-8! shrink-0 max-sm:hidden`}>
          {next.label}
        </button>
      )}
      <span className="ml-auto flex items-center gap-3">
        <span className="flex max-lg:hidden"><MiniTrack /></span>
        <Toggle label="Open the run">
          <ChevronUp />
        </Toggle>
      </span>
    </section>
  );
}

// What happened, left to right: what broke, when, and what came close.
export function Run() {
  const { showRun } = useWorkspace();
  if (!showRun) return <Line />;
  return (
    <section aria-label="Run" className="run-area relative shrink-0 border-t text-[13px]">
      <div className="min-h-0">
        <Scroll className="h-full"><div className="py-4 pr-5 pl-5.5"><Answer /></div></Scroll>
      </div>
      <div className="flex min-h-0 min-w-0 flex-col px-5 pt-3 pb-3 sm:border-l">
        <Timeline />
      </div>
      <div className="min-h-0 border-l max-xl:hidden">
        <Scroll className="h-full"><div className="p-4"><Nearby /></div></Scroll>
      </div>
      <Toggle label="Close the run" className="absolute top-2.5 right-2.5">
        <ChevronDown />
      </Toggle>
    </section>
  );
}
