"use client";

import { useMemo, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { ChevronUp, Pause, Play } from "lucide-react";
import { Segmented } from "@/components/field-parts";
import { formatRateCompact } from "@/lib/simulation/capacity";
import {
  estimateNodeLatency,
  formatLatency,
} from "@/lib/simulation/latency-display";
import { profileLabel } from "@/lib/simulation/load-profile";
import type { Frame } from "@/lib/simulation/types";
import { Slider } from "../components/slider";
import { clock, SECONDS } from "../scene";
import { linePath, peaksOf } from "./chart";
import { profileOf, SPEEDS, usePlusContext, type Shape } from "./use-plus";

const lostIn = ({ totals }: Frame) => totals.dropped + totals.lost;

// The slowest 1 in 100 requests, seen from the busiest traffic source.
function slowestIn(frame: Frame, sources: string[]) {
  const [busiest] = sources
    .map((id) => frame.nodes[id])
    .filter(Boolean)
    .sort((a, b) => b.offered - a.offered);
  const estimate = busiest && estimateNodeLatency(busiest);
  return estimate ? formatLatency(estimate.p99) : "–";
}

function Timeline() {
  const { run, second, seek } = usePlusContext();
  const [hover, setHover] = useState<number | null>(null);
  const { frames } = run;
  const paths = useMemo(() => {
    if (!frames.length) return null;
    const sent = peaksOf(frames, (frame) => frame.totals.generated);
    const lost = peaksOf(frames, lostIn);
    const top = Math.max(1, ...sent) * 1.05;
    // Lost requests hang from the top of the sent line.
    const answered = sent.map((value, i) => Math.max(0, value - lost[i]));
    // Small losses are a thin line at true scale, so a strip marks when.
    const marks = lost.map(
      (value, i) => `${value >= 0.5 ? "var(--hot-fill)" : "var(--track)"} ${i}% ${i + 1}%`,
    );
    return {
      sent: linePath(sent, top),
      answered: linePath(answered, top),
      strip: `linear-gradient(to right, ${marks.join(",")})`,
    };
  }, [frames]);
  const left = (at: number) => `${((at - 1) / (SECONDS - 1)) * 100}%`;
  const peek = hover ? frames[hover - 1] : null;
  return (
    <div>
      <div
        className="relative h-14 rounded-md has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ring"
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const share = (event.clientX - box.left) / box.width;
          setHover(Math.round(Math.min(1, Math.max(0, share)) * (SECONDS - 1)) + 1);
        }}
        onPointerLeave={() => setHover(null)}>
        {paths && (
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full">
            <path d={`${paths.sent}L100,100L0,100Z`} fill="var(--hot-fill)" />
            <path d={`${paths.answered}L100,100L0,100Z`} fill="var(--card)" />
            <path
              d={`${paths.answered}L100,100L0,100Z`}
              fill="var(--primary)"
              opacity=".28"
            />
            <path
              d={paths.answered}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 bg-card opacity-55"
          style={{ left: left(second) }}
        />
        {hover && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 w-px bg-(--line)"
            style={{ left: left(hover) }}
          />
        )}
        <span
          aria-hidden
          className="pointer-events-none absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
          style={{ left: left(second) }}>
          <span className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-foreground" />
        </span>
        {hover && peek && (
          <div
            aria-hidden
            className="panel pointer-events-none absolute bottom-full z-10 mb-3 w-40 -translate-x-1/2 px-3 py-2 text-xs"
            style={{ left: `clamp(5rem, ${left(hover)}, calc(100% - 5rem))` }}>
            <div className="mb-1 font-semibold">{clock(hover)}</div>
            {[
              ["Sent", peek.totals.generated],
              ["Lost", lostIn(peek)],
            ].map(([name, value]) => (
              <div key={name} className="flex justify-between">
                <span className="text-muted-foreground">{name}</span>
                {formatRateCompact(value as number)}/s
              </div>
            ))}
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
      <div
        aria-hidden
        className="mt-1 h-1 rounded-full bg-(--track)"
        style={{ background: paths?.strip }}
      />
      <div
        aria-hidden
        className="mt-1 flex justify-between text-xs text-muted-foreground">
        {[0, 1, 2, 3, 4, 5].map((minute) => (
          <span key={minute}>{minute}:00</span>
        ))}
      </div>
    </div>
  );
}

const shapes: { value: Shape; label: string; description: string }[] = [
  { value: "constant", label: "Steady", description: "Traffic stays the same." },
  { value: "spike", label: "Spike", description: "Jumps up, then goes back to normal. Like a flash sale." },
  { value: "step", label: "Surge", description: "Jumps up and stays there." },
  { value: "ramp", label: "Ramp", description: "Climbs slowly, then stays there." },
];

function Setting({
  label,
  text,
  ...slider
}: {
  label: string;
  text: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium">{text}</span>
      </div>
      <Slider label={label} valueText={text} {...slider} className="w-full" />
    </div>
  );
}

function TrafficMenu() {
  const { load, setLoad } = usePlusContext();
  const [host, setHost] = useState<HTMLElement | null>(null);
  const { shape, factor, startS, durationS } = load;
  const label = profileLabel(profileOf(load));
  return (
    <Popover.Root>
      <Popover.Trigger className="press flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium hover:bg-(--hover) aria-expanded:bg-(--hover)">
        <span className="text-muted-foreground max-sm:hidden">Traffic</span>
        <span className="first-letter:uppercase">{label}</span>
        <ChevronUp className="size-3.5 text-muted-foreground" />
      </Popover.Trigger>
      <span ref={setHost} className="contents" />
      <Popover.Portal container={host}>
        <Popover.Positioner side="top" align="end" sideOffset={14} className="z-50">
          <Popover.Popup className="panel enter w-80 max-w-[92vw] space-y-3 p-4 text-[13px] outline-none">
            <Popover.Title className="text-sm font-semibold">Traffic</Popover.Title>
            <Segmented
              label="Shape of the traffic"
              value={shape}
              options={shapes}
              onChange={(next) => setLoad({ ...load, shape: next })}
            />
            {shape !== "constant" && (
              <>
                <Setting
                  label="Grows to"
                  text={`${factor}× normal`}
                  value={factor}
                  min={1}
                  max={10}
                  step={0.5}
                  onChange={(value) => setLoad({ ...load, factor: value })}
                />
                <Setting
                  label="Starts at"
                  text={clock(startS)}
                  value={startS}
                  min={0}
                  max={240}
                  step={10}
                  onChange={(value) => setLoad({ ...load, startS: value })}
                />
              </>
            )}
            {(shape === "spike" || shape === "ramp") && (
              <Setting
                label={shape === "spike" ? "Lasts" : "Takes"}
                text={clock(durationS)}
                value={durationS}
                min={10}
                max={240}
                step={10}
                onChange={(value) => setLoad({ ...load, durationS: value })}
              />
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function RunPanel() {
  const { playing, toggle, speed, setSpeed, second, frame, parts } =
    usePlusContext();
  const Sign = playing ? Pause : Play;
  const lost = frame ? lostIn(frame) : 0;
  const answered =
    frame && frame.totals.generated > 0
      ? `${Math.floor((frame.totals.goodput / frame.totals.generated) * 1000) / 10}%`
      : "–";
  const stats = [
    { name: "Sent", value: `${formatRateCompact(frame?.totals.generated ?? 0)}/s`, sign: null },
    { name: "Answered", value: answered, sign: "var(--primary)" },
    { name: "Lost", value: `${formatRateCompact(lost)}/s`, sign: "var(--hot-fill)" },
    {
      name: "Slowest 1%",
      value: frame
        ? slowestIn(
            frame,
            parts.filter((p) => p.data.preset === "client").map((p) => p.id),
          )
        : "–",
      sign: null,
    },
  ];
  return (
    <section aria-label="Run" className="panel px-4 pt-3 pb-2.5">
      <div className="mb-3 flex items-center gap-3">
        <button
          type="button"
          aria-label={playing ? "Pause" : "Play"}
          title={`${playing ? "Pause" : "Play"} (space)`}
          onClick={toggle}
          className="press grid size-9 shrink-0 place-items-center rounded-full bg-foreground text-(--card) hover:opacity-90">
          <Sign className={`size-4 fill-current ${playing ? "" : "translate-x-px"}`} />
        </button>
        <span className="w-9 text-sm font-semibold">{clock(second)}</span>
        <div
          role="group"
          aria-label="Speed"
          className="flex rounded-lg bg-(--track) p-0.5 text-xs font-medium max-sm:hidden">
          {SPEEDS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={speed === value}
              onClick={() => setSpeed(value)}
              className="press h-7 min-w-9 rounded-md px-2 text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm">
              {value}×
            </button>
          ))}
        </div>
        <dl className="mx-auto flex gap-7 text-[13px] max-md:gap-4 max-sm:mx-0 max-sm:ml-1">
          {stats.map(({ name, value, sign }) => (
            <div
              key={name}
              className={`flex items-baseline gap-2 ${name === "Lost" ? "" : name === "Answered" ? "max-md:hidden" : "max-lg:hidden"}`}>
              <dt className="flex items-center gap-1.5 text-muted-foreground">
                {sign && (
                  <span
                    aria-hidden
                    className="size-2 rounded-xs"
                    style={{ background: sign }}
                  />
                )}
                {name}
              </dt>
              <dd
                className="min-w-10 font-semibold"
                style={{ color: name === "Lost" && lost >= 0.5 ? "var(--hot)" : undefined }}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <span className="max-sm:ml-auto">
          <TrafficMenu />
        </span>
      </div>
      <Timeline />
    </section>
  );
}
