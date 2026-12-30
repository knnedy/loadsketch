"use client";

import { useId, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { ChevronDown } from "lucide-react";
import {
  loadFactorAt,
  profileLabel,
  STEADY,
  TICKS_PER_SECOND,
  type LoadProfile,
} from "@/lib/simulation/load-profile";
import { Field } from "@/components/controls";
import { Scroll } from "@/components/scroll";
import { clock } from "@/lib/simulation/recording";
import { SECONDS } from "@/lib/simulation/run-settings";
import { useRun } from "../run-provider";
import { perSecond } from "@/lib/simulation/recording";
import { sentBy } from "@/lib/simulation/traffic";
import { Amount } from "./amount";
import { linePath } from "./load-chart";

type Shape = LoadProfile["kind"];

// Changing the shape keeps the size and timing that still apply.
function reshape(load: LoadProfile, kind: Shape): LoadProfile {
  const factor =
    load.kind === "ramp" ? load.to : load.kind === "constant" ? 3 : load.factor;
  const startS = load.kind === "constant" ? 60 : load.startS;
  const durationS =
    load.kind === "spike" || load.kind === "ramp" ? load.durationS : 120;
  switch (kind) {
    case "constant":
      return STEADY;
    case "spike":
      return { kind, startS, durationS, factor };
    case "step":
      return { kind, startS, factor };
    case "ramp":
      return { kind, startS, durationS, from: 1, to: factor };
  }
}

const shapes: { kind: Shape; name: string; does: string }[] = [
  { kind: "constant", name: "Steady", does: "Stays the same" },
  { kind: "spike", name: "Spike", does: "Jumps up and back" },
  { kind: "step", name: "Surge", does: "Jumps up and stays" },
  { kind: "ramp", name: "Ramp", does: "Climbs, then stays" },
];

const POINTS = 100;
// The traffic over a whole run, as the engine will send it.
const factorsOf = (load: LoadProfile) =>
  Array.from({ length: POINTS }, (_, i) =>
    loadFactorAt(load, Math.round(((i + 0.5) / POINTS) * SECONDS * TICKS_PER_SECOND)),
  );

// All four at one scale and with the same settings, so only the shape differs.
function Shapes({ base, value, onChange }: { base: LoadProfile; value: Shape | null; onChange: (kind: Shape) => void }) {
  const name = useId();
  const lines = shapes.map(({ kind }) => factorsOf(reshape(base, kind)));
  const top = Math.max(1, ...lines.flat()) * 1.1;
  return (
    <div role="radiogroup" aria-label="Shape of the traffic" className="grid grid-cols-4 gap-1.5 sm:gap-2">
      {shapes.map(({ kind, name: title, does }, i) => {
        const line = linePath(lines[i], top);
        return (
          <label
            key={kind}
            className="press relative flex cursor-pointer flex-col overflow-hidden rounded-lg border hover:bg-(--hover) has-checked:border-primary has-checked:bg-primary/6 has-checked:ring-1 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
            <input
              type="radio"
              name={name}
              checked={kind === value}
              onChange={() => onChange(kind)}
              className="sr-only"
            />
            <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="mt-2.5 h-9 w-full sm:mt-3 sm:h-12">
              <path d={`${line}L100,100L0,100Z`} fill="var(--answered)" opacity=".18" />
              <path d={line} fill="none" stroke="var(--answered)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            </svg>
            <span className="border-t px-1 py-1.5 max-sm:text-center sm:px-3 sm:py-2">
              <span className="block leading-4.5 font-semibold">{title}</span>
              <span className="block text-xs leading-4 text-muted-foreground max-sm:sr-only">{does}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

// The shape as a small drawing, the same as in the window it opens.
function Outline({ load }: { load: LoadProfile }) {
  const factors = factorsOf(load);
  return (
    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="h-3 w-5 shrink-0 overflow-visible">
      <path d={linePath(factors, Math.max(2, ...factors))} fill="none" stroke="var(--answered)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

// `tall` also says how much is sent, where there is no slider beside it.
export function Traffic({ tall = false }: { tall?: boolean }) {
  const sent = useRun((s) => sentBy(s.graph));
  const load = useRun((s) => s.load);
  const setLoad = useRun((s) => s.setLoad);
  const climb = useRun((s) => s.climb);
  // Going to steady and back keeps the size and timing someone chose.
  const [chosen, setChosen] = useState<LoadProfile>(STEADY);
  const base = load.kind === "constant" ? chosen : load;
  const factor =
    load.kind === "constant" ? 1 : load.kind === "ramp" ? load.to : load.factor;
  return (
    <Popover.Root>
      <Popover.Trigger title="What happens to traffic" className={`press -mr-1.5 shrink-0 rounded-sm px-1.5 font-medium whitespace-nowrap hover:bg-(--hover) ${tall ? "py-1.5 text-left" : ""}`}>
        {tall && !climb && sent > 0 && <span className="block leading-5 font-semibold">{perSecond(sent)}</span>}
        <span className="flex h-6 items-center gap-1.5">
          {!climb && <Outline load={load} />}
          <span className="first-letter:uppercase">{climb ? "Climbing" : profileLabel(load)}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" align="end" sideOffset={16} collisionPadding={12} className="z-50">
          <Popover.Popup className="panel pop flex max-h-(--available-height) w-92 max-w-[calc(100vw-1.5rem)] sm:w-152 origin-(--transform-origin) flex-col overflow-hidden text-sm outline-none">
            <Scroll>
              <div className="space-y-4 p-4">
                <Popover.Title className="text-sm font-semibold">
                  What happens to traffic
                </Popover.Title>
                <Shapes
                  base={base}
                  value={climb ? null : load.kind}
                  onChange={(kind) => {
                    setChosen(base);
                    setLoad(reshape(base, kind));
                  }}
                />
                {!climb && <Amount className="md:hidden" />}
                {climb && (
                  <p className="leading-4.5 text-muted-foreground">
                    Traffic is climbing to find the limit. Choose one to go back to a normal run.
                  </p>
                )}
                {!climb && load.kind !== "constant" && (
                  <div className={`grid gap-x-5 gap-y-4 ${load.kind === "step" ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
                    <Field
                      label="Grows to"
                      hint="Times the normal traffic."
                      unit="×"
                      min={0}
                      max={10}
                      limit={100}
                      step={0.5}
                      value={factor}
                      onChange={(value) =>
                        setLoad(load.kind === "ramp" ? { ...load, to: value } : { ...load, factor: value })
                      }
                    />
                    <Field
                      label="Starts at"
                      hint={`${clock(load.startS)} into the run.`}
                      unit="s"
                      min={0}
                      max={290}
                      step={10}
                      value={load.startS}
                      onChange={(startS) => setLoad({ ...load, startS })}
                    />
                    {(load.kind === "spike" || load.kind === "ramp") && (
                      <Field
                        label={load.kind === "spike" ? "Lasts" : "Climbs for"}
                        hint={`Until ${clock(load.startS + load.durationS)}.`}
                        unit="s"
                        min={1}
                        max={240}
                        limit={3600}
                        step={10}
                        value={load.durationS}
                        onChange={(durationS) => setLoad({ ...load, durationS })}
                      />
                    )}
                  </div>
                )}
              </div>
            </Scroll>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
