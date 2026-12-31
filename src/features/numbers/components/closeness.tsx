"use client";

import { useId, useState } from "react";
import { mostOff, type Group, type Measure } from "../agreement";

const MEASURES: { id: Measure; name: string; unit: string; edge: number; less: string; more: string }[] = [
  { id: "answered", name: "Requests answered", unit: "points", edge: 5, less: "we say fewer", more: "we say more" },
  { id: "typical", name: "Typical answer", unit: "%", edge: 30, less: "we say faster", more: "we say slower" },
  { id: "slowest", name: "Slowest 1%", unit: "%", edge: 30, less: "we say faster", more: "we say slower" },
];

const amount = (value: number, unit: string) => (unit === "%" ? `${value}%` : `${value} ${value === 1 ? "point" : unit}`);

// One dot for each design. In the middle both ways say the same.
export function Closeness({ groups }: { groups: Group[] }) {
  const name = useId();
  const [chosen, setChosen] = useState<Measure>("answered");
  const { unit, edge, less, more } = MEASURES.find(({ id }) => id === chosen)!;
  const shown = groups.filter(({ gaps }) => gaps[chosen].length > 0);
  const rest = groups.length - shown.length;
  return (
    <div>
      <div role="radiogroup" aria-label="What to compare" className="flex w-fit max-w-full gap-1 rounded-xl bg-(--track) p-1">
        {MEASURES.map((measure) => (
          <label
            key={measure.id}
            className="press flex h-9 cursor-pointer items-center rounded-lg px-3 text-sm font-medium text-muted-foreground hover:text-foreground has-checked:bg-(--raised) has-checked:text-foreground has-checked:shadow-low has-focus-visible:outline-2 has-focus-visible:outline-ring max-sm:px-2 max-sm:text-xs max-sm:whitespace-nowrap max-sm:tracking-tight">
            <input type="radio" name={name} checked={measure.id === chosen} onChange={() => setChosen(measure.id)} className="sr-only" />
            {measure.name}
          </label>
        ))}
      </div>
      <div aria-hidden className="mt-6 grid text-xs text-muted-foreground sm:grid-cols-[17rem_1fr_8rem] sm:gap-x-6">
        <div className="grid grid-cols-3 sm:col-start-2">
          <span>{less}</span>
          <span className="text-center font-medium text-foreground">the same</span>
          <span className="text-right">{more}</span>
        </div>
      </div>
      <ul className="mt-2 divide-y border-y">
        {shown.map(({ about, gaps }) => {
          const all = gaps[chosen];
          return (
            <li key={about} className="grid grid-cols-[1fr_auto] items-center gap-x-6 py-2.5 text-sm leading-5 sm:h-12 sm:grid-cols-[17rem_1fr_8rem] sm:py-0">
              <span className="text-pretty">{about}</span>
              <span className="text-right whitespace-nowrap text-muted-foreground sm:order-3">
                up to {amount(mostOff(all), unit)}
              </span>
              <span aria-hidden className="relative h-8 max-sm:col-span-2 sm:order-2 sm:h-full">
                <span className="absolute inset-y-0 left-1/2 border-l border-(--line)" />
                <span className="absolute inset-x-0 top-1/2 border-t border-dashed" />
                {all.map((gap) => (
                  <span
                    key={gap.name}
                    title={gap.name}
                    className="absolute top-1/2 size-2.5 -translate-1/2 rounded-full bg-(--answered) opacity-70 transition-[left] duration-300 ease-(--out) motion-reduce:transition-none"
                    style={{ left: `${50 + (gap.off / edge) * 50}%` }}
                  />
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 flex justify-between text-xs text-muted-foreground sm:mr-38 sm:ml-74">
        <span>{amount(edge, unit)}</span>
        <span>{amount(edge, unit)}</span>
      </p>
      {rest > 0 && <p className="mt-3 text-sm text-muted-foreground">The other {rest} kinds are compared on answers only.</p>}
    </div>
  );
}
