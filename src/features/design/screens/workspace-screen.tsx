"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Icon } from "@iconify/react";
import {
  Boxes,
  ChevronDown,
  LayoutTemplate,
  Pause,
  Play,
  Redo2,
  Search,
  Share2,
  SquareDashed,
  StickyNote,
  Undo2,
} from "lucide-react";
import { categories, componentsByCategory } from "@/lib/catalog/components";
import { formatRateCompact } from "@/lib/simulation/capacity";
import type { LoadProfile } from "@/lib/simulation/load-profile";
import { formatLatency } from "@/lib/simulation/latency-display";
import { summarizeRun } from "@/lib/simulation/summary";
import { FaultMark } from "../components/fault-mark";
import { RunTimeline } from "../components/run-timeline";
import { SurveyDiagram } from "../components/survey-diagram";
import { clock, nodeById, recordRun, type Overrides } from "../scene";

const SECONDS = 300;
const SPIKE: LoadProfile = {
  kind: "spike",
  startS: 60,
  durationS: 120,
  factor: 3,
};
const SPEEDS = [1, 5, 20];

function Palette() {
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const groups = categories
    .map((category) => ({
      ...category,
      items: componentsByCategory(category.category).filter((item) =>
        item.label.toLowerCase().includes(wanted),
      ),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <aside className="hidden w-56 shrink-0 flex-col border-r border-border bg-card lg:flex">
      <div className="p-3">
        <label className="flex h-8 items-center gap-2 rounded-md border border-input px-2 text-muted-foreground focus-within:border-ring">
          <Search className="size-3.5" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a component"
            aria-label="Find a component"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none! placeholder:text-muted-foreground"
          />
        </label>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4 [scrollbar-width:thin]">
        {groups.length === 0 && (
          <p className="px-2 text-[13px] text-muted-foreground">
            Nothing matches “{query}”. Try a category, like cache.
          </p>
        )}
        {groups.map((group) => (
          <section key={group.category} className="mb-3">
            <h3 className="px-2 py-1 text-xs font-semibold text-muted-foreground">
              {group.label}
            </h3>
            {group.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="press flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13px] hover:bg-secondary">
                <Icon icon={item.icon} className="brand size-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </section>
        ))}
      </div>
    </aside>
  );
}

const FIELDS = {
  capacity: { label: "Capacity", unit: "req/s", min: 50, max: 1500, step: 50 },
  buffer: { label: "Buffer", unit: "requests", min: 0, max: 5000, step: 100 },
} as const;

export function WorkspaceScreen() {
  const [overrides, setOverrides] = useState<Overrides>({});
  const applied = useDeferredValue(overrides);
  const { graph, frames } = useMemo(
    () => recordRun(applied, SPIKE, SECONDS),
    [applied],
  );
  const summary = useMemo(() => summarizeRun(frames, graph), [frames, graph]);

  const [second, setSecond] = useState(112);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(5);
  const [selected, setSelected] = useState("db");

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(
      () => setSecond((now) => Math.min(SECONDS, now + 1)),
      1000 / speed,
    );
    return () => clearInterval(timer);
  }, [running, speed]);

  const playing = running && second < SECONDS;
  const visible = useMemo(
    () => frames.slice(Math.max(0, second - 40), second),
    [frames, second],
  );

  const broken = summary?.nodes
    .filter((node) => node.firstRefusedAt !== null)
    .sort((a, b) => a.firstRefusedAt! - b.firstRefusedAt!)[0];
  const node = nodeById.get(selected)!;
  const config = graph.nodes.find((item) => item.id === selected)!;
  const stats = summary?.nodes.find((item) => item.id === selected);
  const now = frames[second - 1].nodes[selected];
  const editable = Number.isFinite(config.capacity) && selected === "db";

  return (
    <div className="flex h-[calc(100dvh-2.25rem)] min-h-0 flex-col text-sm">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-card px-3">
        <button
          type="button"
          aria-label="Menu"
          className="press flex items-center gap-1 rounded-md p-1 hover:bg-secondary">
          <FaultMark />
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
        <span className="title text-[15px]">Checkout service</span>
        <span className="hidden text-xs text-muted-foreground sm:inline">
          Saved
        </span>
        <div className="mx-auto hidden items-center gap-0.5 md:flex">
          {[
            [Boxes, "Add component"],
            [SquareDashed, "Group"],
            [StickyNote, "Note"],
            [LayoutTemplate, "Templates"],
            [Undo2, "Undo"],
            [Redo2, "Redo"],
          ].map(([ToolIcon, label]) => (
            <button
              key={label as string}
              type="button"
              aria-label={label as string}
              title={label as string}
              className="press grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground">
              <ToolIcon className="size-4" />
            </button>
          ))}
        </div>
        <button
          type="button"
          className="press ml-auto flex h-8 items-center gap-2 rounded-md border border-input px-3 font-medium hover:bg-secondary md:ml-0">
          <Share2 className="size-3.5" /> Share
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <Palette />
        <SurveyDiagram
          frames={visible}
          running={playing}
          selected={selected}
          onSelect={setSelected}
          className="min-w-0 flex-1"
        />

        <aside className="hidden w-80 shrink-0 overflow-y-auto border-l border-border bg-card md:block">
          <section className="border-b border-border p-5" aria-live="polite">
            {broken ? (
              <>
                <h2 className="title text-xl leading-6">
                  {nodeById.get(broken.id)?.label} gives way at{" "}
                  {clock(broken.firstRefusedAt!)}
                </h2>
                <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
                  {broken.fullAt === null ? "It" : "Its buffer fills, then it"} refuses{" "}
                  {formatRateCompact(broken.refused)} requests while traffic is
                  3×.
                </p>
              </>
            ) : (
              <>
                <h2 className="title text-xl leading-6">
                  It holds through the 3× spike
                </h2>
                <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
                  Every request was answered.
                </p>
              </>
            )}
            {summary && (
              <dl className="mt-4 grid grid-cols-3 gap-3">
                {[
                  [
                    "Answered",
                    `${(Math.floor(summary.successRate * 1000) / 10).toFixed(1)}%`,
                  ],
                  ["Lost", formatRateCompact(summary.dropped + summary.lost)],
                  [
                    "p99, est.",
                    summary.latency ? formatLatency(summary.latency.p99) : "–",
                  ],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="title text-lg">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          <section className="p-5">
            <div className="flex items-center gap-2.5">
              <Icon icon={node.icon} className="brand size-6" />
              <div>
                <h3 className="title leading-5">{node.label}</h3>
                <p className="text-xs text-muted-foreground">{node.note}</p>
              </div>
            </div>
            {editable && (
              <div className="mt-5 space-y-4">
                {(Object.keys(FIELDS) as (keyof typeof FIELDS)[]).map((key) => {
                  const field = FIELDS[key];
                  const value =
                    overrides[selected]?.[key] ?? node.config[key] ?? 0;
                  return (
                    <label key={key} className="block">
                      <span className="flex items-baseline justify-between text-[13px]">
                        <span className="font-medium">{field.label}</span>
                        <span>
                          <b className="font-semibold">
                            {value.toLocaleString("en")}
                          </b>{" "}
                          <span className="text-muted-foreground">
                            {field.unit}
                          </span>
                        </span>
                      </span>
                      <input
                        type="range"
                        min={field.min}
                        max={field.max}
                        step={field.step}
                        value={value}
                        onChange={(e) =>
                          setOverrides((all) => ({
                            ...all,
                            [selected]: {
                              ...all[selected],
                              [key]: Number(e.target.value),
                            },
                          }))
                        }
                        className="slider mt-1 w-full"
                      />
                    </label>
                  );
                })}
              </div>
            )}
            <dl className="mt-5 space-y-2 border-t border-border pt-4 text-[13px]">
              {[
                ["Receiving now", `${formatRateCompact(now.offered)}/s`],
                ["Load now", `${Math.round(now.utilization * 100)}%`],
                ["Waiting now", formatRateCompact(now.queue)],
                [
                  "Highest load",
                  `${Math.round((stats?.peakUtilization ?? 0) * 100)}%`,
                ],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-xs leading-4.5 text-muted-foreground">
              Capacities are assumptions. Read this as the shape of a failure,
              not a forecast.
            </p>
          </section>
        </aside>
      </div>

      <footer className="flex h-32 shrink-0 items-center gap-5 border-t border-border bg-card px-4">
        <div className="flex shrink-0 flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              if (second >= SECONDS) setSecond(1);
              setRunning(!playing);
            }}
            className="press flex h-9 w-36 items-center justify-center gap-2 rounded-md font-semibold hover:brightness-110"
            style={{
              background: "var(--water)",
              color: "var(--water-foreground)",
            }}>
            {playing ? (
              <Pause className="size-4 fill-current" />
            ) : (
              <Play className="size-4 fill-current" />
            )}
            {playing ? "Pause" : "Run"}
            <span className="font-medium opacity-80">{clock(second)}</span>
          </button>
          <div
            role="group"
            aria-label="Speed"
            className="flex rounded-md bg-secondary p-0.5">
            {SPEEDS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={speed === value}
                onClick={() => setSpeed(value)}
                className="press h-6 flex-1 rounded text-xs text-muted-foreground aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:text-foreground">
                {value}×
              </button>
            ))}
          </div>
        </div>
        <RunTimeline
          frames={frames}
          second={second}
          onSeek={(value) => {
            setRunning(false);
            setSecond(value);
          }}
          brokeAt={broken?.firstRefusedAt ?? null}
        />
        <dl className="hidden w-32 shrink-0 space-y-1 text-xs xl:block">
          {[
            ["Sent", "var(--foreground)", frames[second - 1].totals.generated],
            ["Answered", "var(--water)", frames[second - 1].totals.goodput],
            ["Lost", "var(--fault)", frames[second - 1].totals.dropped],
          ].map(([label, color, value]) => (
            <div key={label as string} className="flex items-center gap-2">
              <span
                aria-hidden
                className="size-2 rounded-xs"
                style={{ background: color as string }}
              />
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="ml-auto font-medium">
                {formatRateCompact(value as number)}/s
              </dd>
            </div>
          ))}
        </dl>
      </footer>
    </div>
  );
}
