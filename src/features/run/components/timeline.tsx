"use client";

import { useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { formatLatency } from "@/lib/simulation/latency-display";
import type { Frame } from "@/lib/simulation/types";
import { clock, perSecond } from "@/lib/simulation/recording";
import { SECONDS } from "@/lib/simulation/run-settings";
import { useRun } from "../run-provider";
import { SPEEDS } from "../store/run-store";
import { useGoTo } from "../use-run-actions";
import { Details } from "./details";
import { linePath, peaksOf } from "./load-chart";
import { Traffic } from "./traffic";

const lostIn = ({ totals }: Frame) => totals.dropped + totals.lost;
const place = (second: number) => `${((second - 1) / (SECONDS - 1)) * 100}%`;

const percent = (share: number) =>
  `${share < 1 ? Math.min(99.9, Math.floor(share * 1000) / 10) : 100}%`;

// The whole run in three figures. The first two also name the colours.
function Totals() {
  const findings = useRun((s) => s.findings);
  const summary = useRun((s) => s.run.summary);
  if (!summary) return <span>&nbsp;</span>;
  const { answered, lost } = findings;
  const p99 = summary.latency?.p99;
  const items: { name: string; value: string; sign?: string; hot?: boolean }[] = [
    { name: "answered", value: percent(answered), sign: "var(--answered)" },
    { name: "lost", value: formatRateCompact(lost), sign: "var(--hot-fill)", hot: lost >= 1 },
  ];
  if (p99) items.push({ name: "slowest 1%", value: formatLatency(p99) });
  return (
    <ul aria-label="The whole run" className="flex min-w-0 gap-5 overflow-hidden whitespace-nowrap max-sm:gap-3">
      {items.map(({ name, value, sign, hot }) => (
        <li key={name} className="flex items-baseline gap-1.5 last:min-w-0">
          {sign && <span aria-hidden className="size-2 self-center rounded-xs" style={{ background: sign }} />}
          <span className={`font-semibold ${hot ? "text-(--hot)" : ""}`}>{value}</span>
          <span className="truncate text-muted-foreground">{name}</span>
        </li>
      ))}
    </ul>
  );
}

export function Scrubber() {
  const frames = useRun((s) => s.run.frames);
  const outages = useRun((s) => s.outages);
  const names = useRun((s) => s.names);
  const { problem } = useRun((s) => s.findings);
  const goTo = useGoTo();
  const second = useRun((s) => s.second);
  const seek = useRun((s) => s.seek);
  const [hover, setHover] = useState<number | null>(null);
  const drawn = useMemo(() => {
    if (!frames.length) return null;
    const sent = peaksOf(frames, (frame) => frame.totals.generated);
    const lost = peaksOf(frames, lostIn);
    const top = Math.max(1, ...sent) * 1.05;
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
      strip: `linear-gradient(to right, ${marks.join(",")})`,
    };
  }, [frames]);
  const peek = hover ? frames[hover - 1] : null;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        className="relative min-h-12 flex-1 rounded-md has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ring"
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
            <path d={`${drawn.answered}L100,100L0,100Z`} fill="var(--background)" />
            <path d={`${drawn.answered}L100,100L0,100Z`} fill="var(--answered)" opacity=".24" />
            <path d={drawn.answered} fill="none" stroke="var(--answered)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 left-(--now) bg-background opacity-50" />
        {outages.map(({ id, from, until }) => (
          <span
            key={id}
            className="outage pointer-events-none absolute inset-y-0 flex items-end overflow-hidden p-1 text-[11px] leading-4 font-medium whitespace-nowrap"
            style={{
              left: `${(from / SECONDS) * 100}%`,
              width: `${((until - from) / SECONDS) * 100}%`,
            }}>
            <span className="truncate rounded-sm bg-(--raised) px-1">
              {names.get(id)} down
            </span>
          </span>
        ))}
        {hover && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-(--line)" style={{ left: place(hover) }} />
        )}
        <span aria-hidden className="pointer-events-none absolute -inset-y-1 left-(--now) w-0.5 -translate-x-1/2 rounded-full bg-foreground">
          <span className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-foreground" />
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
      <div aria-hidden className="mt-1 flex justify-between text-[11px] leading-4 text-muted-foreground">
        {[0, 1, 2, 3, 4, 5].map((minute) => (
          <span key={minute}>{minute}:00</span>
        ))}
      </div>
      {problem && (
        <button
          type="button"
          aria-label={problem.title}
          title={problem.title}
          onClick={() => goTo({ kind: "node", id: problem.id }, problem.second)}
          className="press absolute bottom-3.75 z-10 size-3.5 -translate-x-1/2 rounded-full border-2 border-background bg-(--hot-fill) after:absolute after:-inset-2"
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
      className="press grid size-8 shrink-0 place-items-center rounded-full bg-foreground text-background hover:opacity-90 disabled:opacity-40">
      <Sign className={`size-3.5 fill-current ${playing ? "" : "translate-x-px"}`} />
    </button>
  );
}

// The same timeline as one thin line, for when the run is closed.
export function MiniTrack() {
  const { problem } = useRun((s) => s.findings);
  const second = useRun((s) => s.second);
  const seek = useRun((s) => s.seek);
  return (
    <span className="relative h-1 w-56 rounded-full bg-(--track) has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ring">
      <span className="block h-full w-(--now) rounded-full bg-foreground" />
      {problem && (
        <span
          aria-hidden
          className="absolute top-1/2 size-2.5 -translate-1/2 rounded-full border-2 border-background bg-(--hot-fill)"
          style={{ left: place(problem.second) }}
        />
      )}
      <input
        type="range"
        aria-label="Time in the run"
        aria-valuetext={clock(second)}
        min={1}
        max={SECONDS}
        value={second}
        onChange={(event) => seek(Number(event.target.value))}
        className="absolute inset-x-0 -inset-y-2 cursor-ew-resize opacity-0"
      />
    </span>
  );
}

export function Timeline() {
  const second = useRun((s) => s.second);
  const speed = useRun((s) => s.speed);
  const setSpeed = useRun((s) => s.setSpeed);
  return (
    <>
      <div className="mb-3 flex shrink-0 items-center gap-3 sm:max-xl:pr-9">
        <PlayButton />
        <span className="text-sm font-semibold">
          {clock(second)}
          <span className="font-normal text-muted-foreground"> / {clock(SECONDS)}</span>
        </span>
        <div role="group" aria-label="Speed" className="flex text-xs font-medium max-sm:hidden">
          {SPEEDS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={speed === value}
              onClick={() => setSpeed(value)}
              className="press h-7 min-w-8 rounded-md px-1.5 text-muted-foreground hover:text-foreground aria-pressed:bg-(--track) aria-pressed:text-foreground">
              {value}×
            </button>
          ))}
        </div>
        <span className="ml-auto"><Traffic /></span>
      </div>
      <Scrubber />
      <div className="mt-2 flex shrink-0 items-center gap-3">
        <Totals />
        <Details />
      </div>
    </>
  );
}
