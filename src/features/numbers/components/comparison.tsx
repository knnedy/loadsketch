"use client";

import { useId, useState, type PointerEvent } from "react";
import { Tile } from "@/components/tile";
import { clock } from "@/lib/simulation/recording";
import type { Played } from "../agreement";
import { SITUATIONS } from "../situations";
import "../numbers.css";

// Each value is the average of two seconds.
const STEP = 2;
const GRID = 100;
const percent = (share: number) => `${(share * 100).toFixed(1)}%`;

function Chart({ run, wrong, from, until }: { run: Played; wrong: string; from: number; until: number }) {
  const [at, setAt] = useState<number | null>(null);
  const { ours, each } = run;
  const count = ours.answered.length;
  const seconds = count * STEP;
  const top = Math.max(...ours.answered, ...each.answered) * 1.22;
  const x = (second: number) => `${(second / seconds) * 100}%`;
  const y = (value: number) => 100 - (value / top) * 100;
  const path = (values: number[]) => values.map((value, i) => `${i ? "L" : "M"}${i + 0.5},${y(value).toFixed(2)}`).join("");
  const lines = Array.from({ length: Math.floor(top / GRID) + 1 }, (_, i) => i * GRID);
  const look = (event: PointerEvent) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    setAt(Math.min(count - 1, Math.max(0, Math.floor(((event.clientX - left) / width) * count))));
  };
  return (
    <div aria-hidden className="pl-9">
      <div className="relative h-52 touch-pan-y sm:h-72 lg:h-80" onPointerMove={look} onPointerDown={look} onPointerLeave={() => setAt(null)}>
        {lines.map((value) => (
          <div key={value} className="absolute inset-x-0 border-t" style={{ top: `${y(value)}%` }}>
            <span className="absolute -left-9 w-7 -translate-y-1/2 text-right text-xs text-muted-foreground">{value}</span>
          </div>
        ))}
        <div className="absolute inset-y-0 bg-(--hover)" style={{ left: x(from), width: x(until - from) }}>
          <span className="absolute top-1.5 left-2 text-xs font-medium whitespace-nowrap">{wrong}</span>
        </div>
        <svg key={run.id} viewBox={`0 0 ${count} 100`} preserveAspectRatio="none" className="both-ways absolute inset-0 size-full">
          <path d={path(each.answered)} fill="none" stroke="var(--muted-foreground)" strokeWidth="1.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={path(ours.answered)} fill="none" stroke="var(--answered)" strokeWidth="2.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {at !== null && (
          <div className="pointer-events-none">
            <div className="absolute inset-y-0 border-l border-foreground" style={{ left: x((at + 0.5) * STEP) }} />
            {/* Beside the line, and never past the edge. */}
            <dl
              className="panel absolute bottom-2 grid w-45 grid-cols-[1fr_auto] gap-x-3 px-2.5 py-1.5 text-xs whitespace-nowrap"
              style={{ [at > count / 2 ? "right" : "left"]: `clamp(0px, ${100 * Math.min(at + 0.5, count - at - 0.5) / count}% + 8px, 100% - 11.25rem)` }}>
              <dt className="col-span-2 mb-0.5 text-muted-foreground">Answered a second, at {clock(at * STEP)}</dt>
              <dt>Surgescape</dt>
              <dd className="text-right font-semibold">{ours.answered[at]}</dd>
              <dt>Every request</dt>
              <dd className="text-right font-semibold">{each.answered[at]}</dd>
            </dl>
          </div>
        )}
      </div>
      <div className="relative mt-1.5 h-4 text-xs text-muted-foreground">
        {[0, 60, 120, 180, 240, 300].map((second) => (
          <span key={second} className={`absolute ${second === 0 ? "" : second === 300 ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: x(second) }}>
            {clock(second)}
          </span>
        ))}
      </div>
    </div>
  );
}

// The same five minutes worked out both ways, drawn over each other.
export function Comparison({ runs, looks }: { runs: Played[]; looks: Record<string, { icon: string; kind: string }> }) {
  const name = useId();
  const [chosen, setChosen] = useState(SITUATIONS[0].id);
  const now = SITUATIONS.find(({ id }) => id === chosen)!;
  const run = runs.find(({ id }) => id === chosen)!;
  const ways = [
    { name: "Surgescape", share: run.ours.successRate, line: "h-[3px] bg-(--answered)" },
    { name: "Following every request", share: run.each.successRate, line: "h-px bg-muted-foreground" },
  ];
  return (
    <section aria-label="The same run, worked out both ways" className="grid overflow-hidden rounded-2xl border bg-card shadow-low lg:grid-cols-[20rem_1fr]">
      <div role="radiogroup" aria-label="What goes wrong" className="grid grid-cols-2 gap-1 border-b p-2 lg:flex lg:flex-col lg:border-r lg:border-b-0 lg:p-3">
        {SITUATIONS.map(({ id, title, says }) => (
          <label
            key={id}
            className="press flex min-h-11 cursor-pointer flex-col justify-center rounded-lg px-3 py-2 text-sm leading-5 font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground has-checked:bg-(--track) has-checked:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring">
            <input type="radio" name={name} checked={id === chosen} onChange={() => setChosen(id)} className="sr-only" />
            {title}
            {id === chosen && <span className="mt-1 mb-1 font-normal text-pretty text-muted-foreground max-lg:hidden">{says}</span>}
          </label>
        ))}
      </div>
      <div className="min-w-0 p-4 sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <ol aria-label="The design" className="flex items-center">
            {now.parts.map((part, i) => (
              <li key={part.id} className="flex items-center">
                {i > 0 && <span aria-hidden className="mx-1.5 h-px w-3 bg-(--line) sm:mx-2 sm:w-5" />}
                <span className="flex items-center gap-2">
                  <span className={`rounded-[30%] ${part.hurt ? "outline-2 outline-offset-2 outline-(--hot-fill)" : ""}`}>
                    <Tile {...looks[part.id]} size={28} />
                  </span>
                  <span className="text-sm whitespace-nowrap max-md:sr-only">{part.name}</span>
                </span>
              </li>
            ))}
          </ol>
          <dl className="flex gap-x-6 gap-y-3 max-[374px]:flex-col">
            {ways.map((way) => (
              <div key={way.name} className="flex flex-col-reverse">
                <dt className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span aria-hidden className={`w-4 rounded-full ${way.line}`} />
                  {way.name}
                </dt>
                <dd className="text-xl font-semibold tracking-tight whitespace-nowrap">
                  {percent(way.share)} <span className="text-sm font-normal tracking-normal text-muted-foreground">answered</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <Chart key={run.id} run={run} {...now} />
        <p className="mt-4 max-w-160 min-h-10 text-sm leading-5 text-pretty text-muted-foreground max-sm:min-h-20 lg:hidden">{now.says}</p>
      </div>
    </section>
  );
}
