"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Popover } from "@base-ui/react/popover";
import { ChevronDown, Target } from "lucide-react";
import { popup } from "@/components/menu";
import { USUAL_GOAL, type Goal } from "@/lib/simulation/goal";
import { goalTime, partsOf, readPercent, readTime } from "@/lib/simulation/goal-text";
import { resultOf, useComparison, useGoal, useRun } from "../run-provider";
import { useFigures } from "./totals";

// What each one means to the people who wait.
const PARTS = [
  { value: 90, says: "1 in 10 may miss out" },
  { value: 95, says: "1 in 20 may miss out" },
  { value: 99, says: "1 in 100 may miss out" },
  { value: 99.9, says: "1 in 1,000 may miss out" },
];
const TIMES = [
  { value: 100, says: "Feels instant" },
  { value: 300, says: "Feels quick" },
  { value: 1000, says: "A short wait" },
  { value: 3000, says: "A long wait" },
];
const words = {
  met: { text: "Met", ink: "text-(--ok)" },
  missed: { text: "Missed", ink: "text-(--hot)" },
  close: { text: "Too close", ink: "text-(--warm)" },
};

// Goes through the choices, from the box above them too.
function moveOn(event: KeyboardEvent<HTMLElement>) {
  const by = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (!by) return;
  event.preventDefault();
  const all = [...event.currentTarget.querySelectorAll<HTMLElement>("input, button")];
  all.at((all.indexOf(document.activeElement as HTMLElement) + by) % all.length)?.focus();
}

interface NumberProps {
  label: string;
  value: number;
  text: string;
  unit: string;
  choices: { value: number; says: string }[];
  textOf: (value: number) => string;
  read: (text: string) => number | null;
  goalWith: (value: number) => Goal;
}

// One number of the sentence. Each choice says what this run would make of it.
function Changeable({ label, value, text, unit, choices, textOf, read, goalWith }: NumberProps) {
  const [open, setOpen] = useState(false);
  const run = useRun((s) => s.run);
  const setGoal = useRun((s) => s.setGoal);
  const box = useRef<HTMLInputElement>(null);
  const choose = (next: number | null) => {
    if (next !== null && next !== value) setGoal(goalWith(next));
    setOpen(false);
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={`${label}, now ${text}`}
        className="press inline-flex h-8 items-center gap-1 rounded-md bg-(--track) pr-1.5 pl-2 font-semibold whitespace-nowrap hover:bg-[color-mix(in_oklch,var(--track),var(--foreground)_8%)] data-popup-open:bg-[color-mix(in_oklch,var(--track),var(--foreground)_8%)]">
        {text}
        <ChevronDown aria-hidden className="size-3.5 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="start" sideOffset={6} collisionPadding={12} className="z-50 outline-none">
          <Popover.Popup initialFocus={box} onKeyDown={moveOn} className={`${popup} w-72`}>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                choose(read(box.current!.value));
              }}
              className="mb-1 flex h-9 items-center gap-1 rounded-lg border border-(--field) bg-(--well) px-2.5 has-focus-visible:border-primary">
              <Popover.Title className="flex-1 text-muted-foreground">{label}</Popover.Title>
              <input
                ref={box}
                inputMode="decimal"
                aria-label={label}
                defaultValue={value}
                onFocus={(event) => event.target.select()}
                className="w-16 bg-transparent text-right font-semibold outline-none!"
              />
              <span className="text-muted-foreground">{unit}</span>
            </form>
            <ul>
              {choices.map((choice) => {
                const { verdict } = resultOf(run, goalWith(choice.value)) ?? {};
                return (
                  <li key={choice.value}>
                    <button
                      type="button"
                      aria-current={choice.value === value || undefined}
                      onClick={() => choose(choice.value)}
                      className="press flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left outline-none hover:bg-(--hover) focus-visible:bg-(--hover) aria-current:bg-primary/8">
                      <span className="w-15 shrink-0 font-semibold">{textOf(choice.value)}</span>
                      <span className="flex-1 text-xs text-muted-foreground">{choice.says}</span>
                      {verdict && <span className={`text-xs font-medium ${words[verdict].ink}`}>{words[verdict].text}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

// All requests side by side, and how far the ones in time have to come.
function Parts({ goal, before }: { goal: Goal; before?: string }) {
  const { inTime, late, lost } = partsOf(useGoal()!.result);
  const part = "h-full transition-[width] duration-(--slow) ease-(--out) motion-reduce:transition-none";
  return (
    <div aria-hidden className="relative mt-6 h-2.5">
      <div className="flex h-full overflow-hidden rounded-full bg-(--track)">
        <span className={`${part} bg-(--answered)`} style={{ width: inTime }} />
        <span className={`${part} bg-(--warm-fill)`} style={{ width: late }} />
        <span className={`${part} bg-(--hot-fill)`} style={{ width: lost }} />
      </div>
      {before && <span className="absolute -inset-y-1 border-l-[1.5px] border-dashed border-foreground" style={{ left: before }} />}
      <span
        className="absolute -top-5 -translate-x-full pr-px text-tiny leading-4 text-muted-foreground transition-[left] duration-(--slow) ease-(--out) motion-reduce:transition-none"
        style={{ left: `calc(${goal.percent}% + 2px)` }}>
        goal
      </span>
      <span
        className="absolute -inset-y-1 w-0.75 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card transition-[left] duration-(--slow) ease-(--out) motion-reduce:transition-none"
        style={{ left: `${goal.percent}%` }}
      />
    </div>
  );
}

// The goal as one sentence. Its two numbers are what you change.
function Sentence({ goal }: { goal: Goal }) {
  const { percent, ms } = goal;
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-base">
      <Changeable
        label="How many"
        value={percent}
        text={`${percent}%`}
        unit="%"
        choices={PARTS}
        textOf={(value) => `${value}%`}
        read={readPercent}
        goalWith={(value) => ({ ...goal, percent: value })}
      />
      answered within
      <Changeable
        label="How soon"
        value={ms}
        text={goalTime(ms)}
        unit="ms"
        choices={TIMES}
        textOf={goalTime}
        read={readTime}
        goalWith={(value) => ({ ...goal, ms: value })}
      />
    </p>
  );
}

function Legend() {
  const figures = useFigures();
  return (
    <ul aria-label="The whole run" className="mt-3 flex justify-between gap-3">
      {figures.map(({ name, sign, now, hot }) => (
        <li key={name}>
          <span className={`block text-xl leading-6 font-semibold ${hot ? "text-(--hot)" : ""}`}>{now}</span>
          <span className="flex items-center gap-1.5 text-sm leading-4 whitespace-nowrap text-muted-foreground">
            <span aria-hidden className="size-2 rounded-xs" style={{ background: sign }} />
            {name}
          </span>
        </li>
      ))}
    </ul>
  );
}

// What the design has to do, and how near it is.
export function GoalPart() {
  const found = useGoal();
  const setGoal = useRun((s) => s.setGoal);
  const compared = useComparison();
  if (!found) return null;
  const then = compared && resultOf(compared.before.run, found.goal);
  return (
    <section aria-label="Your goal" className="border-t px-4 pt-3 pb-3.5">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">Your goal</h3>
        <button
          type="button"
          onClick={() => setGoal(null)}
          className="press -mr-2 h-6 rounded-sm px-2 text-xs text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          Remove
        </button>
      </div>
      <Sentence goal={found.goal} />
      <Parts goal={found.goal} before={then ? partsOf(then).inTime : undefined} />
      {!compared && <Legend />}
    </section>
  );
}

// Without a goal, one line offers one.
export function SetGoal() {
  const setGoal = useRun((s) => s.setGoal);
  return (
    <button
      type="button"
      onClick={() => setGoal(USUAL_GOAL)}
      className="flex h-11 w-full items-center gap-2 border-t px-4 text-left font-medium hover:bg-(--hover) focus-visible:-outline-offset-2!">
      <Target aria-hidden className="size-4 text-muted-foreground" />
      Set a goal
      <span className="ml-auto text-xs font-normal text-muted-foreground">
        like {USUAL_GOAL.percent}% within {goalTime(USUAL_GOAL.ms)}
      </span>
    </button>
  );
}
