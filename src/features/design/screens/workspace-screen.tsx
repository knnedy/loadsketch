"use client";

import {
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import {
  ChevronDown,
  LayoutTemplate,
  Pause,
  Play,
  Plus,
  Redo2,
  SquareDashed,
  StickyNote,
  Undo2,
} from "lucide-react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { formatLatency } from "@/lib/simulation/latency-display";
import { profileLabel, type LoadProfile } from "@/lib/simulation/load-profile";
import { Diagram } from "../components/diagram";
import { Fader } from "../components/fader";
import { Inspector } from "../components/inspector";
import { Logo } from "../components/logo";
import { QuickAdd } from "../components/quick-add";
import { Timeline } from "../components/timeline";
import {
  clock,
  findCapacity,
  nodeById,
  recordRun,
  SECONDS,
  type Overrides,
} from "../scene";

const SPEEDS = [1, 5, 20];
const HISTORY = 40;

type Shape = "spike" | "ramp" | "step";
const SHAPES: { id: Shape; label: string }[] = [
  { id: "spike", label: "Spike" },
  { id: "ramp", label: "Climb" },
  { id: "step", label: "Surge" },
];

function profileFor(shape: Shape, factor: number): LoadProfile {
  if (shape === "spike") {
    return { kind: "spike", startS: 60, durationS: 120, factor };
  }
  return shape === "step"
    ? { kind: "step", startS: 60, factor }
    : { kind: "ramp", startS: 30, durationS: 210, from: 1, to: factor };
}

const ghost =
  "press rounded-lg text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground";

export function WorkspaceScreen() {
  const [overrides, setOverrides] = useState<Overrides>({});
  const [shape, setShape] = useState<Shape>("spike");
  const [factor, setFactor] = useState(3);
  const profile = useMemo(() => profileFor(shape, factor), [shape, factor]);
  const input = useMemo(() => ({ overrides, profile }), [overrides, profile]);
  const applied = useDeferredValue(input);
  const { graph, frames, summary } = useMemo(
    () => recordRun(applied.overrides, applied.profile),
    [applied],
  );

  const [second, setSecond] = useState(112);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(5);
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [traffic, setTraffic] = useState(false);
  const [finding, startFinding] = useTransition();
  const [fix, setFix] = useState<{
    input: typeof input;
    capacity: number | null;
  } | null>(null);

  const playing = running && second < SECONDS;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(
      () => setSecond((now) => Math.min(SECONDS, now + 1)),
      1000 / speed,
    );
    return () => clearInterval(timer);
  }, [playing, speed]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { target } = event;
      const free =
        target === document.body ||
        (target instanceof HTMLInputElement && target.type === "range");
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setAdding(true);
      }
      if (event.key === "Escape") setSelected(null);
      if (event.key === " " && free) {
        event.preventDefault();
        setRunning((now) => !now);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const visible = useMemo(
    () => frames.slice(Math.max(0, second - HISTORY), second),
    [frames, second],
  );
  const broken = summary.nodes
    .filter((item) => item.firstRefusedAt !== null)
    .sort((a, b) => a.firstRefusedAt! - b.firstRefusedAt!)[0];
  const brokenName = broken && nodeById.get(broken.id)!.label;
  const known = fix?.input === input ? fix : null;
  const node = selected ? nodeById.get(selected) : null;

  const change = (id: string, values: Overrides[string]) =>
    setOverrides((all) => ({ ...all, [id]: { ...all[id], ...values } }));

  return (
    <div className="flex h-[calc(100dvh-2.75rem)] flex-col p-2 pt-0 text-sm sm:h-dvh">
      <header className="flex h-12 shrink-0 items-center gap-1 px-1.5">
        <button
          type="button"
          aria-label="Menu"
          className={`${ghost} flex h-8 items-center gap-1.5 px-2 text-foreground`}>
          <Logo className="size-4.5" />
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
        <a href="/design/workspace" className={`${ghost} px-2 py-1.5 max-sm:hidden`}>
          Projects
        </a>
        <span aria-hidden className="text-muted-foreground/50 max-sm:hidden">
          /
        </span>
        <span className="truncate px-2 font-medium">Checkout service</span>
        <span className="hidden text-xs text-muted-foreground sm:inline">
          Saved
        </span>
        <button
          type="button"
          className="press ml-auto h-8 rounded-lg px-3 font-medium hover:bg-[var(--hover)]">
          Share
        </button>
        <span
          aria-hidden
          className="ml-1 grid size-7 place-items-center rounded-full bg-muted text-xs font-medium">
          D
        </span>
      </header>

      <main className="relative min-h-0 flex-1 overflow-hidden rounded-2xl shadow-[0_0_0_1px_var(--border)]">
        <Diagram
          graph={graph}
          frames={visible}
          moving={playing}
          selected={selected}
          onSelect={(id) => setSelected((now) => (now === id ? null : id))}
          inset={{
            top: 76,
            bottom: 112,
            left: 52,
            right: node ? 312 : 0,
          }}
          className="size-full"
        />

        <div
          role="toolbar"
          aria-label="Tools"
          aria-orientation="vertical"
          className="floating absolute top-1/2 left-3 z-10 flex -translate-y-1/2 flex-col gap-0.5 rounded-xl p-1 max-sm:hidden">
          <button
            type="button"
            aria-label="Add a component"
            title="Add a component (⌘K)"
            onClick={() => setAdding(true)}
            className="press mb-0.5 grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground hover:opacity-90">
            <Plus className="size-4.5" />
          </button>
          {[
            { icon: SquareDashed, label: "Group" },
            { icon: StickyNote, label: "Note" },
            { icon: LayoutTemplate, label: "Templates" },
            { icon: Undo2, label: "Undo" },
            { icon: Redo2, label: "Redo" },
          ].map(({ icon: ToolIcon, label }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              className={`${ghost} grid size-9 place-items-center`}>
              <ToolIcon className="size-4" />
            </button>
          ))}
        </div>

        <section
          aria-live="polite"
          className="absolute top-5 z-10 max-w-[calc(100%-2rem)] px-4 sm:px-6">
          {broken ? (
            <>
              <h1 className="text-xl font-medium tracking-tight sm:text-[22px]">
                {brokenName} runs out of room at {clock(broken.firstRefusedAt!)}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1 text-[13.5px] text-muted-foreground">
                {known?.capacity ? (
                  <>
                    It needs {known.capacity.toLocaleString("en")}/s to lose
                    nothing.
                    <button
                      type="button"
                      onClick={() =>
                        change(broken.id, { capacity: known.capacity! })
                      }
                      className="press rounded-md px-1.5 py-0.5 font-medium text-foreground underline decoration-[var(--edge)] underline-offset-4 hover:decoration-current">
                      Set it
                    </button>
                  </>
                ) : (
                  <>
                    {formatRateCompact(summary.dropped + summary.lost)} requests
                    lost.{" "}
                    {known
                      ? "More capacity here is not enough on its own."
                      : null}
                    <button
                      type="button"
                      onClick={() => {
                        setRunning(false);
                        setSecond(broken.firstRefusedAt!);
                        setSelected(broken.id);
                      }}
                      className="press rounded-md px-1.5 py-0.5 font-medium text-foreground underline decoration-[var(--edge)] underline-offset-4 hover:decoration-current">
                      Show me
                    </button>
                    {!known && (
                      <button
                        type="button"
                        disabled={finding}
                        onClick={() =>
                          startFinding(() =>
                            setFix({
                              input,
                              capacity: findCapacity(
                                broken.id,
                                overrides,
                                profile,
                              ),
                            }),
                          )
                        }
                        className="press rounded-md px-1.5 py-0.5 font-medium text-foreground underline decoration-[var(--edge)] underline-offset-4 hover:decoration-current disabled:opacity-60">
                        Find a fix
                      </button>
                    )}
                  </>
                )}
              </p>
            </>
          ) : (
            <>
              <h1 className="text-xl font-medium tracking-tight sm:text-[22px]">
                Everything keeps up
              </h1>
              <p className="mt-1 text-[13.5px] text-muted-foreground">
                No requests lost in a {profileLabel(profile)}.
                {summary.latency &&
                  ` The slowest 1% take over ${formatLatency(summary.latency.p99)}, estimated.`}
              </p>
            </>
          )}
        </section>

        {node && (
          <Inspector
            key={node.id}
            node={node}
            config={graph.nodes.find((item) => item.id === node.id)!}
            frames={frames}
            second={second}
            moving={playing}
            onChange={(values) => change(node.id, values)}
            onClose={() => setSelected(null)}
          />
        )}

        <div
          className="absolute bottom-3 left-1/2 z-10 w-[min(860px,calc(100%-1.5rem))] -translate-x-1/2 transition-transform duration-200 ease-[var(--out)] motion-reduce:transition-none"
          style={node ? { marginLeft: -156, maxWidth: "calc(100% - 340px)" } : undefined}>
          {traffic && (
            <div className="floating enter absolute right-0 bottom-full mb-2 w-72 origin-bottom-right rounded-2xl p-4">
              <div role="group" aria-label="Pattern" className="flex gap-1">
                {SHAPES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={shape === item.id}
                    onClick={() => setShape(item.id)}
                    className="press h-8 flex-1 rounded-lg text-[13px] text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:font-medium aria-pressed:text-foreground">
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="mt-4 flex items-baseline justify-between text-[12.5px]">
                <span className="text-muted-foreground">Peak</span>
                <span className="font-medium">
                  {factor}× normal traffic
                </span>
              </div>
              <Fader
                label="Peak traffic"
                valueText={`${factor} times normal`}
                value={factor}
                min={1}
                max={8}
                step={0.5}
                onChange={setFactor}
                className="mt-0.5 w-full"
              />
            </div>
          )}
          <div className="floating flex items-center gap-4 rounded-2xl p-2.5 pr-3.5">
            <button
              type="button"
              aria-label={playing ? "Pause" : "Run"}
              onClick={() => {
                if (second >= SECONDS) setSecond(1);
                setRunning(!playing);
              }}
              className="press grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground hover:opacity-90">
              {playing ? (
                <Pause className="size-5 fill-current" />
              ) : (
                <Play className="size-5 translate-x-px fill-current" />
              )}
            </button>
            <div className="shrink-0">
              <div className="w-11 text-lg sm:w-20 leading-6 font-medium">
                {clock(second)}
              </div>
              <div role="group" aria-label="Speed"
                className="hidden gap-2 text-xs sm:flex">
                {SPEEDS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={speed === value}
                    onClick={() => setSpeed(value)}
                    className="press text-muted-foreground hover:text-foreground aria-pressed:font-medium aria-pressed:text-foreground">
                    {value}×
                  </button>
                ))}
              </div>
            </div>
            <Timeline
              frames={frames}
              second={second}
              onSeek={(value) => {
                setRunning(false);
                setSecond(value);
              }}
            />
            <button
              type="button"
              aria-expanded={traffic}
              onClick={() => setTraffic(!traffic)}
              className={`${ghost} hidden h-10 shrink-0 items-center gap-1.5 px-2.5 text-[13px] text-foreground sm:flex`}>
              {profileLabel(profile)}
              <ChevronDown
                className={`size-3.5 text-muted-foreground transition-transform duration-150 ${traffic ? "" : "rotate-180"}`}
              />
            </button>
          </div>
        </div>
      </main>
      <QuickAdd open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
