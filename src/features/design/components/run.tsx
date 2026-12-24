"use client";

import { useMemo } from "react";
import { Pause, Play } from "lucide-react";
import { clock, healthOf, SECONDS, type Run } from "../scene";
import { useEditorContext } from "../use-editor";
import { Slider } from "./slider";

export function PlayButton({
  className = "size-9 rounded-lg",
}: {
  className?: string;
}) {
  const { playing, toggle } = useEditorContext();
  const Sign = playing ? Pause : Play;
  return (
    <button
      type="button"
      aria-label={playing ? "Pause" : "Play"}
      onClick={toggle}
      className={`press grid shrink-0 place-items-center bg-primary text-primary-foreground hover:opacity-90 ${className}`}>
      <Sign className={`size-4 fill-current ${playing ? "" : "translate-x-px"}`} />
    </button>
  );
}

const PARTS = 100;

// The whole run as one strip: red where requests were lost, amber where
// something was waiting or nearly full.
function stripOf(frames: Run["frames"]) {
  const span = frames.length / PARTS;
  const stops = Array.from({ length: PARTS }, (_, i) => {
    const health = frames
      .slice(Math.floor(i * span), Math.floor((i + 1) * span))
      .flatMap((frame) => Object.values(frame.nodes).map(healthOf));
    const color = health.includes("hot")
      ? "var(--hot-fill)"
      : health.includes("warm")
        ? "var(--warm-fill)"
        : "var(--track)";
    return `${color} ${i}% ${i + 1}%`;
  });
  return stops.length && frames.length
    ? `linear-gradient(to right, ${stops.join(",")})`
    : "var(--track)";
}

export function Scrubber({ className = "" }: { className?: string }) {
  const { run, second, seek } = useEditorContext();
  const strip = useMemo(() => stripOf(run.frames), [run]);
  const left = `${((second - 1) / (SECONDS - 1)) * 100}%`;
  return (
    <div
      className={`relative h-5 min-w-0 flex-1 rounded-full has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring ${className}`}>
      <div
        aria-hidden
        className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full"
        style={{ background: strip }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 h-4 w-1.5 -translate-1/2 rounded-full bg-foreground ring-2 ring-(--scrub-gap,var(--card))"
        style={{ left }}
      />
      <input
        type="range"
        aria-label="Time in the run"
        aria-valuetext={clock(second)}
        min={1}
        max={SECONDS}
        value={second}
        onChange={(event) => seek(Number(event.target.value))}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </div>
  );
}

export function Clock({ className = "" }: { className?: string }) {
  const { second } = useEditorContext();
  return (
    <span className={`w-9 shrink-0 text-[13px] font-medium ${className}`}>
      {clock(second)}
    </span>
  );
}

export function Spike({ className = "w-40" }: { className?: string }) {
  const { factor, setFactor } = useEditorContext();
  return (
    <label className={`flex shrink-0 items-center gap-2.5 text-[13px] ${className}`}>
      <span className="text-muted-foreground">Spike</span>
      <Slider
        label="Spike size"
        valueText={`${factor} times normal traffic`}
        value={factor}
        min={1}
        max={6}
        step={0.5}
        onChange={setFactor}
        className="min-w-0 flex-1"
      />
      <span className="w-7 text-right font-medium">{factor}×</span>
    </label>
  );
}
