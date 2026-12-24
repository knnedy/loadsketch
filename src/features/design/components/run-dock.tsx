"use client";

import { Pause, Play } from "lucide-react";
import { clock } from "../scene";
import type { Playback } from "../use-playback";
import { Fader } from "./fader";
import { Timeline } from "./timeline";

export function RunDock({
  playback,
  factor,
  onFactor,
}: {
  playback: Playback;
  factor: number;
  onFactor: (factor: number) => void;
}) {
  const { playing, second, frames, toggle, seek } = playback;
  return (
    <div className="floating flex items-center gap-4 rounded-2xl p-2.5 pr-4">
      <button
        type="button"
        aria-label={playing ? "Pause" : "Play"}
        onClick={toggle}
        className="press grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground hover:opacity-90">
        {playing ? (
          <Pause className="size-5 fill-current" />
        ) : (
          <Play className="size-5 translate-x-px fill-current" />
        )}
      </button>
      <span className="w-11 shrink-0 text-lg font-medium">{clock(second)}</span>
      <Timeline frames={frames} second={second} onSeek={seek} />
      <div className="hidden w-40 shrink-0 sm:block">
        <div className="flex justify-between text-[12.5px]">
          <span className="text-muted-foreground">Spike</span>
          <span className="font-medium">{factor}× traffic</span>
        </div>
        <Fader
          label="Spike size"
          valueText={`${factor} times normal traffic`}
          value={factor}
          min={1}
          max={6}
          step={0.5}
          onChange={onFactor}
          className="w-full"
        />
      </div>
    </div>
  );
}
