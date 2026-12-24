"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Pause, Play } from "lucide-react";
import {
  estimateNodeLatency,
  formatLatency,
} from "@/lib/simulation/latency-display";
import type { Frame, SimGraph } from "@/lib/simulation/types";
import { linePath, peaksOf } from "../canvas/chart";
import { percent } from "../panel/results";
import { SPEEDS } from "../playback";
import { clock, perSecond, SECONDS } from "../recording";
import { usePlayback, useWorkspace } from "../use-workspace";
import { Traffic } from "./traffic";

const lostIn = ({ totals }: Frame) => totals.dropped + totals.lost;
const place = (second: number) => `${((second - 1) / (SECONDS - 1)) * 100}%`;

// The slowest 1 in 100 requests, seen from the busiest traffic source.
function slowestIn(frame: Frame, graph: SimGraph) {
  const [busiest] = graph.nodes
    .filter((node) => node.role === "source")
    .map(({ id }) => frame.nodes[id])
    .sort((a, b) => b.offered - a.offered);
  const estimate = busiest && estimateNodeLatency(busiest);
  return estimate ? formatLatency(estimate.p99) : "–";
}

function Now() {
  const { run } = useWorkspace();
  const second = usePlayback((s) => s.second);
  const frame = run.frames[second - 1];
  if (!frame) return null;
  const lost = lostIn(frame);
  const { generated, goodput } = frame.totals;
  const items = [
    { name: "Sent", value: perSecond(generated), show: "max-xl:hidden" },
    {
      name: "Answered",
      value: generated > 0 ? percent(goodput / generated) : "–",
      sign: "var(--answered)",
      show: "max-sm:hidden",
    },
    { name: "Lost", value: perSecond(lost), sign: "var(--hot-fill)", hot: lost >= 0.5 },
    { name: "p99", value: slowestIn(frame, run.graph), show: "max-xl:hidden" },
  ];
  return (
    <dl className="flex gap-5 text-[13px] max-md:gap-4">
      {items.map(({ name, value, sign, hot, show = "" }) => (
        <div key={name} className={`flex items-baseline gap-1.5 ${show}`}>
          <dt className="flex items-center gap-1.5 text-muted-foreground">
            {sign && <span aria-hidden className="size-2 rounded-xs" style={{ background: sign }} />}
            {name}
          </dt>
          <dd className={`min-w-11 font-semibold ${hot ? "text-(--hot)" : ""}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Scrubber() {
  const { run, outages, names, findings, goTo } = useWorkspace();
  const second = usePlayback((s) => s.second);
  const seek = usePlayback((s) => s.seek);
  const [hover, setHover] = useState<number | null>(null);
  const { frames } = run;
  const { problem } = findings;
  const drawn = useMemo(() => {
    if (!frames.length) return null;
    const sent = peaksOf(frames, (frame) => frame.totals.generated);
    const lost = peaksOf(frames, lostIn);
    const top = Math.max(1, ...sent) * 1.05;
    // Lost requests hang from the top of the sent line.
    const answered = sent.map((value, i) => Math.max(0, value - lost[i]));
    // Small losses are a thin line at true scale, so the floor marks when.
    const marks = lost.map(
      (value, i) =>
        `${value >= 0.5 ? "var(--hot-fill)" : "transparent"} ${i}% ${i + 1}%`,
    );
    return {
      sent: linePath(sent, top),
      answered: linePath(answered, top),
      floor: `linear-gradient(to right, ${marks.join(",")})`,
    };
  }, [frames]);
  const peek = hover ? frames[hover - 1] : null;

  return (
    <div className="relative">
      <div
        className="chart-well relative h-14 rounded-[10px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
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
            className="absolute inset-0 size-full rounded-[10px]">
            <path d={`${drawn.sent}L100,100L0,100Z`} fill="var(--hot-fill)" />
            <path d={`${drawn.answered}L100,100L0,100Z`} fill="var(--surface)" />
            <path d={`${drawn.answered}L100,100L0,100Z`} fill="var(--answered)" opacity=".24" />
            <path d={drawn.answered} fill="none" stroke="var(--answered)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 left-(--now) rounded-r-[10px] bg-(--surface) opacity-55" />
        <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-0.75" style={{ background: drawn?.floor }} />
        {outages.map(({ id, from, until }) => (
          <span
            key={id}
            className="outage pointer-events-none absolute inset-y-0 flex items-start overflow-hidden p-1 text-[11px] leading-4 font-medium whitespace-nowrap"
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
      <div aria-hidden className="mt-1.5 flex justify-between text-[11px] leading-4 text-muted-foreground">
        {[0, 1, 2, 3, 4, 5].map((minute) => (
          <span key={minute}>{minute}:00</span>
        ))}
      </div>
      {problem && (
        <button
          type="button"
          title={problem.title}
          onClick={() => goTo({ kind: "node", id: problem.id }, problem.second)}
          className={`press absolute top-7 z-10 h-5 rounded-md bg-(--raised) px-1.5 text-[11px] font-semibold whitespace-nowrap text-(--hot) shadow-(--edge) after:absolute after:-inset-1.5 ${problem.second > SECONDS * 0.8 ? "-translate-x-full -ml-1.5" : "ml-1.5"}`}
          style={{ left: place(problem.second) }}>
          Breaks at {clock(problem.second)}
        </button>
      )}
    </div>
  );
}

function PlayButton() {
  const { run } = useWorkspace();
  const playing = usePlayback((s) => s.playing) && run.frames.length > 0;
  const toggle = usePlayback((s) => s.toggle);
  const Sign = playing ? Pause : Play;
  return (
    <button
      type="button"
      aria-label={playing ? "Pause" : "Play"}
      title={`${playing ? "Pause" : "Play"} (space)`}
      disabled={!run.frames.length}
      onClick={toggle}
      className="press grid size-8 shrink-0 place-items-center rounded-full bg-foreground text-background hover:opacity-90 disabled:opacity-40">
      <Sign className={`size-3.5 fill-current ${playing ? "" : "translate-x-px"}`} />
    </button>
  );
}

// What stays of the timeline once it is closed.
export function MiniPlayer() {
  const { toggleTimeline } = useWorkspace();
  const second = usePlayback((s) => s.second);
  return (
    <section
      aria-label="Run"
      className="bar enter absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2.5 rounded-full! p-1 text-[13px]">
      <PlayButton />
      <span className="w-8 font-semibold">{clock(second)}</span>
      <span aria-hidden className="h-1 w-28 overflow-hidden rounded-full bg-(--track) max-sm:w-16">
        <span className="block h-full w-(--now) rounded-full bg-foreground" />
      </span>
      <button
        type="button"
        aria-label="Open the timeline"
        title="Open the timeline"
        onClick={toggleTimeline}
        className="press grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-(--hover) hover:text-foreground">
        <ChevronUp className="size-4" />
      </button>
    </section>
  );
}

export function Timeline() {
  const { toggleTimeline } = useWorkspace();
  const second = usePlayback((s) => s.second);
  const speed = usePlayback((s) => s.speed);
  const setSpeed = usePlayback((s) => s.setSpeed);
  return (
    <section aria-label="Run" className="px-1 pt-2.5 pb-2 max-sm:px-3">
      <div className="mb-2.5 flex items-center gap-2">
        <PlayButton />
        <span className="ml-1 text-sm font-semibold">
          {clock(second)}
          <span className="font-normal text-muted-foreground max-sm:hidden"> / {clock(SECONDS)}</span>
        </span>
        <button
          type="button"
          aria-label={`Speed, ${speed} times`}
          title="Change the speed"
          onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
          className="press h-8 min-w-10 rounded-lg px-2 text-[13px] font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground max-sm:hidden">
          {speed}×
        </button>
        <Traffic />
        <span className="ml-auto"><Now /></span>
        <button
          type="button"
          aria-label="Close the timeline"
          title="Close"
          onClick={toggleTimeline}
          className="press ml-1 grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          <ChevronDown className="size-4" />
        </button>
      </div>
      <Scrubber />
    </section>
  );
}
