"use client";

import { useMemo, useState } from "react";
import { Icon } from "@iconify/react";
import { componentCatalog } from "@/lib/catalog/components";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { Wordmark } from "../components/fault-mark";
import { SurveyDiagram } from "../components/survey-diagram";
import { healthOf } from "../scene";
import { useLiveRun } from "../use-live-run";

const BASE_RATE = 2000;
// The last word slips along a fault while the demo below is losing requests.
function Headline({ broken }: { broken: boolean }) {
  return (
    <h1 className="display text-[clamp(2.9rem,8vw,7.25rem)]">
      <span className="sr-only">See where it breaks</span>
      <span aria-hidden>
        See where it{" "}
        <span className="whitespace-nowrap">
          bre
          <span className="break" data-broken={broken}>
            aks
          </span>
        </span>
      </span>
    </h1>
  );
}

const primary =
  "press inline-flex h-11 items-center rounded-md bg-primary px-5 font-semibold text-primary-foreground hover:opacity-90";

export function LandingScreen() {
  const [load, setLoad] = useState(1);
  const frames = useLiveRun(load);
  const frame = frames.at(-1);
  const failing = healthOf(frame?.nodes.db) === "failing";
  const queue = frame?.nodes.db?.queue ?? 0;
  const icons = useMemo(
    () => [
      ...new Map(
        componentCatalog
          .filter((item) => !item.icon.startsWith("lucide"))
          .map((item) => [item.icon, item]),
      ).values(),
    ],
    [],
  );

  return (
    <main className="flex-1 overflow-x-clip">
      <header className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-5 sm:px-8">
        <Wordmark />
        <a href="#start" className="ml-auto text-sm font-medium">
          Sign in
        </a>
      </header>

      <section className="mx-auto max-w-7xl px-5 pt-10 sm:px-8 sm:pt-16">
        <Headline broken={failing} />
        <div className="mt-7 flex flex-col gap-6 pb-8 sm:flex-row sm:items-end sm:justify-between">
          <p className="max-w-[52ch] text-lg leading-7 text-muted-foreground">
            Draw your system, run traffic through it and watch what gives way
            first. This one is running now. Push it.
          </p>
          <a href="#start" className={`${primary} shrink-0 self-start`}>
            Draw your own
          </a>
        </div>
      </section>

      <section
        aria-label="Live demo"
        className="border-y border-border bg-[color-mix(in_oklch,var(--card)_45%,var(--background))]">
        <SurveyDiagram
          frames={frames}
          running
          className="h-56 sm:h-96 lg:h-[30rem]"
        />
        <div className="border-t border-border bg-card">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-5 sm:px-8 lg:flex-row lg:items-center lg:gap-10">
            <label className="flex flex-1 items-center gap-4">
              <span className="shrink-0 text-sm font-medium">Traffic</span>
              <input
                type="range"
                min={0.5}
                max={5}
                step={0.1}
                value={load}
                onChange={(e) => setLoad(Number(e.target.value))}
                aria-valuetext={`${Math.round(load * BASE_RATE)} requests per second`}
                className="slider w-full"
              />
              <output className="title w-32 shrink-0 text-right text-lg">
                {Math.round(load * BASE_RATE).toLocaleString("en")}/s
              </output>
            </label>
            <p
              className="flex min-h-10 items-center text-sm leading-5 lg:w-96"
              style={{ color: failing ? "var(--fault)" : undefined }}>
              {failing
                ? `PostgreSQL's buffer is full. It is losing ${formatRateCompact(frame!.nodes.db.dropped)} requests a second.`
                : queue > 1
                  ? `PostgreSQL is falling behind. ${formatRateCompact(queue)} requests are waiting.`
                  : "Everything is keeping up. Try 5,000 requests a second."}
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-24 sm:px-8 lg:grid-cols-2 lg:gap-20">
        <div>
          <h2 className="display text-4xl sm:text-5xl">
            Read load like a landscape
          </h2>
          <p className="mt-5 max-w-[54ch] leading-7 text-muted-foreground">
            Contour lines rise around the components doing the most work. When
            one can no longer keep up, it cracks. You can find the problem from
            across the room, then open it for the numbers.
          </p>
        </div>
        <div>
          <h2 className="display text-4xl sm:text-5xl">
            Fix it, then run it again
          </h2>
          <p className="mt-5 max-w-[54ch] leading-7 text-muted-foreground">
            Add a cache, a queue or a second instance. Retries, timeouts, rate
            limits and circuit breakers are all simulated, so you also see when a
            fix makes things worse.
          </p>
        </div>
      </section>

      <section className="border-t border-border py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <h2 className="title max-w-[28ch] text-2xl leading-8">
            Build with {componentCatalog.length} components you already know
          </h2>
          <ul className="mt-8 flex flex-wrap gap-2">
            {icons.slice(0, 40).map((item) => (
              <li
                key={item.id}
                className="flex h-10 items-center gap-2 rounded-md border border-border bg-card px-3 text-[13px]">
                <Icon icon={item.icon} className="brand size-4.5" />
                {item.label}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        id="start"
        className="border-t border-border bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-7xl flex-col items-start gap-8 px-5 py-20 sm:px-8 lg:flex-row lg:items-end lg:justify-between">
          <h2 className="display max-w-[14ch] text-5xl sm:text-6xl">
            What breaks first in yours?
          </h2>
          <div>
            <a
              href="#start"
              className="press inline-flex h-11 items-center rounded-md bg-primary-foreground px-5 font-semibold text-primary hover:opacity-90">
              Draw your own
            </a>
            <p className="mt-3 text-sm opacity-80">
              No account needed. Sign in only to save to the cloud.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
