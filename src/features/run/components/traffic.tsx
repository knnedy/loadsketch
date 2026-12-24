"use client";

import { Popover } from "@base-ui/react/popover";
import { ChevronDown } from "lucide-react";
import {
  profileLabel,
  STEADY,
  type LoadProfile,
} from "@/lib/simulation/load-profile";
import { Choice, Field } from "@/components/controls";
import { clock } from "@/lib/simulation/recording";
import { useRun } from "../run-provider";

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

const shapes: { value: Shape; label: string; hint: string }[] = [
  { value: "constant", label: "Steady", hint: "Traffic stays the same." },
  { value: "spike", label: "Spike", hint: "Jumps up, then goes back to normal. Like a flash sale." },
  { value: "step", label: "Surge", hint: "Jumps up and stays there." },
  { value: "ramp", label: "Ramp", hint: "Climbs steadily, then stays there." },
];

export function Traffic() {
  const load = useRun((s) => s.load);
  const setLoad = useRun((s) => s.setLoad);
  const factor =
    load.kind === "constant" ? 1 : load.kind === "ramp" ? load.to : load.factor;
  return (
    <Popover.Root>
      <Popover.Trigger className="press flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border bg-(--raised) px-2.5 text-[13px] font-medium hover:bg-(--hover)">
        <span className="font-normal text-muted-foreground max-md:hidden">Traffic</span>
        <span className="first-letter:uppercase">{profileLabel(load)}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" align="end" sideOffset={10} className="z-50">
          <Popover.Popup className="panel pop w-84 max-w-[94vw] origin-(--transform-origin) space-y-4 p-4 text-[13px] outline-none">
            <Popover.Title className="text-sm font-semibold">
              What happens to traffic
            </Popover.Title>
            <Choice
              label="Shape of the traffic"
              value={load.kind}
              options={shapes}
              onChange={(kind) => setLoad(reshape(load, kind))}
            />
            {load.kind !== "constant" && (
              <>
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
              </>
            )}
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
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
