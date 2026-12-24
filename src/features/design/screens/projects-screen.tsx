"use client";

import { useMemo } from "react";
import { MoreHorizontal, Plus, Search } from "lucide-react";
import { templates } from "@/lib/catalog/templates";
import { contours } from "@/lib/terrain/contours";
import { Wordmark } from "../components/fault-mark";
import { SurveyDiagram } from "../components/survey-diagram";
import { recordRun } from "../scene";

// A map of a diagram: components as blocks, with even relief around them.
function MiniMap({ template }: { template: (typeof templates)[number] }) {
  const { blocks, rings, width, height } = useMemo(() => {
    const items = template.components;
    const right = Math.max(...items.map((item) => item.x)) + 160;
    const bottom = Math.max(...items.map((item) => item.y)) + 90;
    const top = Math.min(...items.map((item) => item.y));
    const w = Math.max(1500, right + 160);
    const h = w * 0.5;
    const inset = (w - right) / 2;
    const shift = (h - (bottom - top)) / 2 - top;
    const placed = items.map((item) => ({
      id: item.id,
      x: item.x + inset,
      y: item.y + shift,
      width: 160,
      height: 90,
      load: 0.62,
    }));
    return {
      blocks: placed,
      rings: contours(placed, w, h, 24),
      width: w,
      height: h,
    };
  }, [template]);
  const byId = new Map(blocks.map((block) => [block.id, block]));

  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
      className="aspect-2/1 w-full">
      {rings.map(({ level, path }) => (
        <path
          key={level}
          d={path}
          fill="none"
          stroke="var(--contour)"
          strokeWidth={4}
          strokeLinecap="round"
        />
      ))}
      {template.edges.map((edge) => {
        const a = byId.get(edge.from)!;
        const b = byId.get(edge.to)!;
        const middle = (a.x + 160 + b.x) / 2;
        return (
          <path
            key={edge.from + edge.to}
            d={`M${a.x + 160} ${a.y + 45}H${middle}V${b.y + 45}H${b.x}`}
            fill="none"
            stroke="var(--water)"
            strokeWidth={9}
            strokeLinejoin="round"
          />
        );
      })}
      {blocks.map((block) => (
        <rect
          key={block.id}
          x={block.x}
          y={block.y}
          width={160}
          height={90}
          rx={16}
          fill="var(--muted-foreground)"
        />
      ))}
    </svg>
  );
}

const edited = ["Edited yesterday", "Edited 4 days ago", "Edited in November"];

export function ProjectsScreen() {
  const last = useMemo(
    () => recordRun({}, { kind: "constant" }, 40).frames,
    [],
  );

  return (
    <main className="flex-1">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-5">
          <Wordmark />
          <span
            aria-hidden
            className="ml-auto grid size-8 place-items-center rounded-md bg-secondary text-xs font-semibold">
            D
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-10">
        <a
          href="/design/workspace"
          className="press group block overflow-hidden rounded-xl border border-border bg-card">
          <SurveyDiagram
            frames={last}
            running={false}
            className="h-40 bg-background sm:h-72"
          />
          <div className="flex items-center gap-4 border-t border-border px-5 py-4">
            <div>
              <h1 className="title text-xl">Checkout service</h1>
              <p className="text-sm text-muted-foreground">
                7 components. Edited 12 minutes ago
              </p>
            </div>
            <span className="ml-auto rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground group-hover:opacity-90">
              Continue
            </span>
          </div>
        </a>

        <div className="mt-12 flex flex-wrap items-center gap-3">
          <h2 className="title mr-auto text-2xl">Projects</h2>
          <label className="flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-muted-foreground">
            <Search className="size-4" />
            <input
              placeholder="Find a project"
              aria-label="Find a project"
              className="w-36 bg-transparent text-sm text-foreground outline-none! placeholder:text-muted-foreground"
            />
          </label>
          <button
            type="button"
            className="press flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90">
            <Plus className="size-4" /> New project
          </button>
        </div>
        <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((template, i) => (
            <li
              key={template.id}
              className="overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-input">
              <div className="bg-background">
                <MiniMap template={template} />
              </div>
              <div className="flex items-center border-t border-border px-4 py-3">
                <div className="min-w-0">
                  <h3 className="title truncate text-[15px]">
                    {template.name}
                  </h3>
                  <p className="text-xs text-muted-foreground">{edited[i]}</p>
                </div>
                <button
                  type="button"
                  aria-label={`More actions for ${template.name}`}
                  className="press ml-auto grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary">
                  <MoreHorizontal className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
