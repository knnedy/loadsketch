"use client";

import { useMemo, useState } from "react";
import { FaultMark } from "../components/fault-mark";
import { SurveyNode } from "../components/survey-node";
import { nodeById, recordRun } from "../scene";

const swatches = [
  ["Water", "--water", "Traffic, selection, Run"],
  ["Ochre", "--strain", "Under strain"],
  ["Vermilion", "--fault", "Losing requests"],
  ["Ink", "--foreground", "Text, main buttons"],
  ["Stone", "--muted-foreground", "Secondary text"],
  ["Contour", "--contour", "Terrain"],
  ["Card", "--card", "Panels, components"],
  ["Ground", "--background", "Canvas, page"],
];

const type = [
  ["display text-6xl", "Display", "60 / wide 750"],
  ["title text-2xl", "Title", "24 / 650"],
  ["title text-base", "Heading", "16 / 650"],
  ["text-sm", "Interface text, set in Archivo at normal width", "14 / 400"],
  ["text-[13px] font-medium", "Labels and values 1,234,567", "13 / 500"],
  ["text-[11px] text-muted-foreground", "Canvas detail 820/s", "11 / 400"],
];

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-6 border-t border-border py-12 lg:grid-cols-[12rem_1fr]">
      <h2 className="title text-lg">{title}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function FoundationsScreen() {
  const [broken, setBroken] = useState(true);
  const db = nodeById.get("db")!;
  const states = useMemo(
    () =>
      [
        ["Not running", 0],
        ["Flowing", 1],
        ["Under strain", 1.8],
        ["Failing", 3],
      ].map(([name, factor]) => ({
        name: name as string,
        frames: factor
          ? recordRun(
              {},
              {
                kind: "ramp",
                startS: 0,
                durationS: 20,
                from: 0.6,
                to: factor as number,
              },
              40,
            ).frames
          : [],
      })),
    [],
  );
  const slipped = states[broken ? 3 : 1].frames;
  const loads = (frames: (typeof states)[number]["frames"]) =>
    frames.map((frame) => frame.nodes.db.utilization);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20">
      <div className="py-16">
        <FaultMark className="size-14" />
        <h1 className="display mt-6 text-5xl sm:text-7xl">
          A landscape with faults
        </h1>
        <p className="mt-5 max-w-[60ch] text-lg leading-7 text-muted-foreground">
          Load rises like terrain. Failure cracks and slips. Everything else
          stays quiet.
        </p>
      </div>

      <Section title="Component health">
        <div className="flex flex-wrap gap-x-8 gap-y-10">
          {states.map(({ name, frames }) => (
            <figure key={name}>
              <SurveyNode
                node={db}
                frame={frames.at(-1)?.nodes.db}
                history={loads(frames)}
              />
              <figcaption className="mt-5 text-[13px] text-muted-foreground">
                {name}
              </figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section title="The fault">
        <div className="flex flex-wrap items-center gap-8">
          <SurveyNode
            node={db}
            frame={slipped.at(-1)?.nodes.db}
            history={loads(slipped)}
          />
          <button
            type="button"
            onClick={() => setBroken(!broken)}
            className="press h-9 rounded-md border border-input bg-card px-4 text-sm font-medium hover:bg-secondary">
            {broken ? "Bring it back" : "Break it"}
          </button>
        </div>
      </Section>

      <Section title="Colour">
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {swatches.map(([name, token, use]) => (
            <li key={token}>
              <div
                className="h-20 rounded-lg border border-border"
                style={{ background: `var(${token})` }}
              />
              <p className="mt-2 text-sm font-semibold">{name}</p>
              <p className="text-xs text-muted-foreground">{use}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Type">
        <ul className="space-y-5">
          {type.map(([className, sample, spec]) => (
            <li
              key={spec}
              className="flex flex-wrap items-baseline justify-between gap-x-6">
              <span className={className}>{sample}</span>
              <span className="text-xs text-muted-foreground">{spec}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Controls">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <button
            type="button"
            className="press h-9 rounded-md px-4 font-semibold hover:brightness-110"
            style={{
              background: "var(--water)",
              color: "var(--water-foreground)",
            }}>
            Run
          </button>
          <button
            type="button"
            className="press h-9 rounded-md bg-primary px-4 font-semibold text-primary-foreground hover:opacity-90">
            New project
          </button>
          <button
            type="button"
            className="press h-9 rounded-md border border-input bg-card px-4 font-medium hover:bg-secondary">
            Share
          </button>
          <button
            type="button"
            className="press h-9 rounded-md px-4 font-medium hover:bg-secondary"
            style={{ color: "var(--fault)" }}>
            Delete project
          </button>
          <button
            type="button"
            disabled
            className="h-9 rounded-md border border-input px-4 font-medium opacity-45">
            Unavailable
          </button>
          <input
            aria-label="Example text field"
            placeholder="Project name"
            className="h-9 rounded-md border border-input bg-card px-3 placeholder:text-muted-foreground"
          />
          <input
            type="range"
            aria-label="Example slider"
            className="slider w-40"
          />
        </div>
      </Section>
    </main>
  );
}
