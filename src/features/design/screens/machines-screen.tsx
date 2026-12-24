"use client";

import { useState } from "react";
import { Fader } from "../components/fader";
import { Machine } from "../components/machine";
import { REST, type MachineKind, type Reading } from "../machines";

const BUFFER = 1000;

const machines: {
  kind: MachineKind;
  name: string;
  text: string;
  reading: Partial<Reading>;
  queues?: boolean;
}[] = [
  {
    kind: "workers",
    name: "Database",
    text: "Slots at work, with a line in front",
    reading: { slots: 10, buffer: BUFFER },
    queues: true,
  },
  {
    kind: "workers",
    name: "API server",
    text: "Slots at work, no line",
    reading: { slots: 30 },
  },
  {
    kind: "cache",
    name: "Cache",
    text: "Hits, and the share passed on",
    reading: { hitRatio: 0.75 },
  },
  {
    kind: "balancer",
    name: "Load balancer",
    text: "Requests dealt out in turn",
    reading: { lanes: 4 },
  },
  {
    kind: "queue",
    name: "Queue",
    text: "Messages waiting to be taken",
    reading: { buffer: BUFFER },
    queues: true,
  },
  {
    kind: "external",
    name: "Outside service",
    text: "Calls going out, no limit of its own",
    reading: {},
  },
];

export function MachinesScreen() {
  const [load, setLoad] = useState(0.55);
  // This page shows drawing states by hand. Real screens use the engine.
  const over = Math.max(0, load - 1);

  return (
    <main className="mx-auto min-h-dvh max-w-[1240px] px-5 pt-16 pb-28 sm:px-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-[clamp(2.2rem,4.6vw,3.75rem)] max-w-[14ch] leading-none font-medium tracking-[-0.035em]">
            Every component, from the inside
          </h1>
          <p className="mt-4 max-w-[56ch] text-[16px] leading-6.5 text-muted-foreground">
            Pale light means work. It turns amber as a component fills up and
            red when it starts losing requests.
          </p>
        </div>
        <label className="floating flex items-center gap-4 rounded-2xl px-5 py-3">
          <span className="text-sm text-muted-foreground">Load</span>
          <Fader
            label="Load"
            value={load}
            min={0}
            max={1.5}
            step={0.01}
            onChange={setLoad}
            className="w-52"
          />
          <span className="w-12 text-right font-medium">
            {Math.round(load * 100)}%
          </span>
        </label>
      </div>
      <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {machines.map((item) => (
          <li key={item.name} className="solid rounded-[20px] p-3">
            <div className="flex justify-center">
              <Machine
                kind={item.kind}
                reading={{
                  ...REST,
                  ...item.reading,
                  load: Math.min(1, load),
                  offered: load,
                  waiting: item.queues ? Math.min(1, over * 2.5) * BUFFER : 0,
                  losing: item.queues
                    ? over >= 0.4
                    : over > 0 && item.kind !== "external",
                }}
                width={344}
                height={150}
                moving
              />
            </div>
            <div className="px-2 pt-4 pb-2">
              <h2 className="font-medium">{item.name}</h2>
              <p className="mt-0.5 text-[13.5px] text-muted-foreground">
                {item.text}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
