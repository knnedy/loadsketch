"use client";

import { useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { Frame } from "@/lib/simulation/types";
import { clock, perSecond } from "@/lib/simulation/recording";
import { SECONDS } from "@/lib/simulation/run-settings";
import { useClimb, useComparison, useRun } from "../run-provider";
import { useGoTo } from "../use-run-actions";
import { linePath, peaksOf } from "./load-chart";

// The same as in the results: no answer, or lost after a hand-off.
export const lostIn = ({ totals }: Frame) =>
  Math.max(0, totals.generated - totals.goodput) + totals.lost;
const place = (second: number) => `${((second - 1) / (SECONDS - 1)) * 100}%`;

// After a change, a dashed line shows what was answered before it.
export function Scrubber({ compare }: { compare: boolean }) {
  const frames = useRun((s) => s.run.frames);
  const outages = useRun((s) => s.outages);
  const names = useRun((s) => s.names);
  const found = useRun((s) => s.findings.problem);
  const { climb } = useClimb();
  const [first] = climb?.limits ?? [];
  // During a climb the limit is what matters, not what breaks after it.
  const problem = climb
    ? first && { id: first.id, second: climb.at, title: "The limit is reached here" }
    : found;
  const goTo = useGoTo();
  const second = useRun((s) => s.second);
  const seek = useRun((s) => s.seek);
  const comparison = useComparison();
  const earlier = compare ? comparison?.before.run.frames : undefined;
  const [hover, setHover] = useState<number | null>(null);
  const drawn = useMemo(() => {
    if (!frames.length) return null;
    const sent = peaksOf(frames, (frame) => frame.totals.generated);
    const lost = peaksOf(frames, lostIn);
    const before = earlier && peaksOf(earlier, (frame) => frame.totals.generated - lostIn(frame));
    const top = Math.max(1, ...sent, ...(before ?? [])) * 1.05;
    // Lost requests hang from the top of the sent line.
    const answered = sent.map((value, i) => Math.max(0, value - lost[i]));
    // Small losses are a thin line at true scale, so a strip marks when.
    const marks = lost.map(
      (value, i) =>
        `${value >= 0.5 ? "var(--hot-fill)" : "var(--track)"} ${i}% ${i + 1}%`,
    );
    return {
      sent: linePath(sent, top),
      answered: linePath(answered, top),
      before: before && linePath(before.map((value) => Math.max(0, value)), top),
      strip: `linear-gradient(to right, ${marks.join(",")})`,
    };
  }, [frames, earlier]);
  const peek = hover ? frames[hover - 1] : null;
  const past = hover ? earlier?.[hover - 1] : null;

  return (
    <div className="relative mt-1">
      <div
        className="relative h-7 rounded-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ring"
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const share = (event.clientX - box.left) / box.width;
          setHover(Math.round(Math.min(1, Math.max(0, share)) * (SECONDS - 1)) + 1);
        }}
        onPointerLeave={() => setHover(null)}>
        {drawn && (
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full">
            <path d={`${drawn.sent}L100,100L0,100Z`} fill="var(--hot-fill)" />
            <path d={`${drawn.answered}L100,100L0,100Z`} fill="var(--card)" />
            <path d={`${drawn.answered}L100,100L0,100Z`} fill="var(--answered)" opacity=".24" />
            <path d={drawn.answered} fill="none" stroke="var(--answered)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            {drawn.before && (
              <path d={drawn.before} fill="none" stroke="var(--foreground)" strokeWidth="1.5" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            )}
          </svg>
        )}
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 left-(--now) bg-(--card) opacity-55" />
        {outages.map(({ id, from, until, copies, slow }) => (
          <span
            key={id}
            data-slow={slow ? true : undefined}
            className="outage pointer-events-none absolute inset-y-0 flex items-end overflow-hidden p-0.5 text-tiny leading-4 font-medium whitespace-nowrap"
            style={{
              left: `${(from / SECONDS) * 100}%`,
              width: `${((until - from) / SECONDS) * 100}%`,
            }}>
            <span className="truncate rounded-sm bg-(--raised) px-1">
              {slow ? "Slow" : copies ? `${copies === 1 ? "1 copy" : `${copies} copies`} down` : "Down"}: {names.get(id)}
            </span>
          </span>
        ))}
        {hover && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-(--line)" style={{ left: place(hover) }} />
        )}
        <span aria-hidden className="pointer-events-none absolute top-0 -bottom-1 left-(--now) w-0.5 -translate-x-1/2 rounded-full bg-foreground">
          <span className="absolute -top-0.5 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-foreground" />
        </span>
        {hover && peek && (
          <div
            aria-hidden
            className="panel pointer-events-none absolute bottom-full z-30 mb-3 w-40 -translate-x-1/2 px-3 py-2 text-xs"
            style={{ left: `clamp(5rem, ${place(hover)}, calc(100% - 5rem))` }}>
            <div className="mb-1 font-semibold">{clock(hover)}</div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sent</span>
              {perSecond(peek.totals.generated)}
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Lost</span>
              {perSecond(lostIn(peek))}
            </div>
            {past && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Lost before</span>
                {perSecond(lostIn(past))}
              </div>
            )}
          </div>
        )}
        <input
          type="range"
          aria-label="Time in the run"
          aria-valuetext={clock(second)}
          min={1}
          max={SECONDS}
          value={second}
          onChange={(event) => seek(Number(event.target.value))}
          className="absolute inset-0 size-full cursor-ew-resize opacity-0"
        />
      </div>
      <div aria-hidden className="mt-1 h-1 rounded-full bg-(--track)" style={{ background: drawn?.strip }} />
      {problem && (
        <button
          type="button"
          aria-label={problem.title}
          title={problem.title}
          onClick={() => goTo({ kind: "node", id: problem.id }, problem.second)}
          className={`press absolute -bottom-1.25 z-10 size-3.5 -translate-x-1/2 rounded-full border-2 border-(--card) after:absolute after:-inset-2 ${!climb && found?.covered ? "bg-(--warm-fill)" : "bg-(--hot-fill)"}`}
          style={{ left: place(problem.second) }}
        />
      )}
    </div>
  );
}

export function PlayButton() {
  const ready = useRun((s) => s.run.frames.length > 0);
  const playing = useRun((s) => s.playing) && ready;
  const toggle = useRun((s) => s.toggle);
  const Sign = playing ? Pause : Play;
  return (
    <button
      type="button"
      aria-label={playing ? "Pause" : "Play"}
      title={`${playing ? "Pause" : "Play"} (space)`}
      disabled={!ready}
      onClick={toggle}
      className="press grid size-10 shrink-0 place-items-center rounded-full bg-foreground text-background hover:opacity-90 disabled:opacity-40">
      <Sign className={`size-4 fill-current ${playing ? "" : "translate-x-px"}`} />
    </button>
  );
}
