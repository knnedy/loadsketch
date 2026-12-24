"use client";

import { useState } from "react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { Diagram } from "../components/diagram";
import { Fader } from "../components/fader";
import { Logo } from "../components/logo";
import { Machine } from "../components/machine";
import { REST, type MachineKind, type Reading } from "../machines";
import { healthOf } from "../scene";
import { useLiveRun } from "../use-live-run";

const BASE_RATE = 2000;

const exhibits: {
  kind: MachineKind;
  name: string;
  text: string;
  reading: Partial<Reading>;
}[] = [
  {
    kind: "workers",
    name: "Databases have a fixed number of hands",
    text: "Each square is one request being worked on. When every square is busy, the next request joins the line on the left.",
    reading: { load: 0.92, waiting: 420, buffer: 1000, slots: 12 },
  },
  {
    kind: "cache",
    name: "Caches answer so others don’t have to",
    text: "The bright part of the bar is answered here. The rest goes on to the next component, and that is what you have to pay for.",
    reading: { load: 0.45, hitRatio: 0.8 },
  },
  {
    kind: "queue",
    name: "Queues buy time, not capacity",
    text: "Work piles up and drains later. If it always arrives faster than it leaves, the queue only delays the failure.",
    reading: { load: 0.7, waiting: 560, buffer: 1000 },
  },
];

const action =
  "press inline-flex h-11 items-center rounded-xl bg-primary px-5 font-medium text-primary-foreground hover:opacity-90";

export function LandingScreen() {
  const [load, setLoad] = useState(1);
  const { graph, frames } = useLiveRun(load);
  const db = frames.at(-1)?.nodes.db;
  const health = healthOf(db);

  return (
    <main className="overflow-x-clip pb-24">
      <header className="mx-auto flex h-18 max-w-[1320px] items-center gap-2.5 px-5 sm:px-8">
        <Logo />
        <span className="text-[17px] font-medium tracking-tight">
          Faultscape
        </span>
        <a
          href="#start"
          className="press ml-auto rounded-lg px-3 py-2 text-sm font-medium hover:bg-[var(--hover)]">
          Sign in
        </a>
      </header>

      <section className="mx-auto max-w-[1320px] px-5 pt-12 pb-10 sm:px-8 sm:pt-20 sm:pb-14">
        <h1 className="max-w-[15ch] text-[clamp(2.6rem,6.4vw,5.5rem)] leading-[0.98] font-medium tracking-[-0.038em] text-balance">
          Run your architecture before you build it
        </h1>
        <div className="mt-7 flex flex-col gap-7 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-[46ch] text-[17px] leading-7 text-muted-foreground">
            Connect real components, send traffic through them and look inside
            each one as it fills up.
          </p>
          <a href="#start" className={`${action} self-start`}>
            Start designing
          </a>
        </div>
      </section>

      <section
        aria-label="Live demo"
        className="mx-auto max-w-[1400px] px-2 sm:px-4">
        <div className="relative overflow-hidden rounded-[22px] shadow-[0_0_0_1px_var(--border)]">
          <Diagram
            graph={graph}
            frames={frames}
            moving
            inset={{ top: 8, right: 0, bottom: 104, left: 0 }}
            className="h-[430px] sm:h-[600px]"
          />
          <div className="floating absolute inset-x-3 bottom-3 mx-auto flex max-w-[760px] flex-col gap-x-6 gap-y-1 rounded-2xl px-5 py-3.5 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-5">
              <Fader
                label="Traffic"
                valueText={`${Math.round(load * BASE_RATE)} requests a second`}
                value={load}
                min={0.5}
                max={5}
                step={0.1}
                onChange={setLoad}
                className="min-w-0 flex-1"
              />
              <output className="w-24 text-right text-lg font-medium">
                {Math.round(load * BASE_RATE).toLocaleString("en")}
                <span className="text-sm text-muted-foreground">/s</span>
              </output>
            </div>
            <p
              className="text-[13px] leading-5 sm:w-64"
              style={{
                color:
                  health === "hot"
                    ? "var(--hot)"
                    : health === "warm"
                      ? "var(--warm)"
                      : "var(--muted-foreground)",
              }}>
              {health === "hot"
                ? `PostgreSQL’s line is full. ${formatRateCompact(db!.dropped)} requests are lost every second.`
                : (db?.queue ?? 0) >= 1
                  ? `PostgreSQL can’t keep up. ${formatRateCompact(db!.queue)} requests are waiting.`
                  : "Real simulation, running now. Drag the traffic up."}
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1320px] px-5 pt-28 sm:px-8">
        <h2 className="max-w-[20ch] text-[clamp(2rem,4vw,3.25rem)] leading-[1.04] font-medium tracking-[-0.035em] text-balance">
          See why it slows down, not only that it did
        </h2>
        <div className="mt-14 grid gap-x-8 gap-y-14 lg:grid-cols-3">
          {exhibits.map((item) => (
            <article key={item.name}>
              <div className="solid flex justify-center rounded-[20px] p-3">
                <Machine
                  kind={item.kind}
                  reading={{ ...REST, offered: 1, ...item.reading }}
                  width={360}
                  height={150}
                  moving
                />
              </div>
              <h3 className="mt-6 text-lg font-medium tracking-tight">
                {item.name}
              </h3>
              <p className="mt-2 max-w-[44ch] text-[15px] leading-6.5 text-muted-foreground">
                {item.text}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section
        id="start"
        className="mx-auto flex max-w-[1320px] flex-col items-start gap-8 px-5 pt-32 sm:px-8 lg:flex-row lg:items-end lg:justify-between">
        <h2 className="max-w-[16ch] text-[clamp(2.2rem,5vw,4.25rem)] leading-none font-medium tracking-[-0.04em]">
          Find your limit while it’s still a drawing
        </h2>
        <div>
          <a href="#start" className={action}>
            Start designing
          </a>
          <p className="mt-3 text-sm text-muted-foreground">
            No account needed. Sign in only to save to the cloud.
          </p>
        </div>
      </section>
    </main>
  );
}
