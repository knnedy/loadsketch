"use client";

import { useState, type ReactNode } from "react";
import { ChevronRight, X } from "lucide-react";
import { useWorkspace } from "../use-workspace";
import { Slider } from "./slider";

export const button =
  "press flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-[13px] font-medium [&_svg]:size-4";
export const primary = `${button} bg-primary text-primary-foreground hover:opacity-90`;
export const secondary = `${button} border bg-(--raised) hover:bg-(--hover)`;

export function ClosePanel() {
  const { closePanel } = useWorkspace();
  return (
    <button
      type="button"
      aria-label="Close panel"
      title="Close"
      onClick={closePanel}
      className="press grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground max-lg:hidden">
      <X className="size-4" />
    </button>
  );
}

export function Section({
  title,
  aside,
  children,
}: {
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="border-t px-4 py-4">
      {title && (
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h3 className="text-[13px] font-semibold">{title}</h3>
          {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
        </div>
      )}
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function Disclosure({
  title,
  aside,
  startOpen = false,
  children,
}: {
  title: string;
  aside?: string;
  startOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  return (
    <section className="border-t">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-11 w-full items-center gap-2 px-4 text-left text-[13px] font-semibold hover:bg-(--hover) focus-visible:-outline-offset-2!">
        <ChevronRight
          aria-hidden
          className={`size-4 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
        />
        {title}
        {aside && (
          <span className="ml-auto truncate text-xs font-normal text-muted-foreground">
            {aside}
          </span>
        )}
      </button>
      {open && <div className="space-y-4 px-4 pt-1 pb-4">{children}</div>}
    </section>
  );
}

const toStop = (value: number) =>
  value < 10 ? 0 : Math.log2(value / 10) * 10 + 1;
const fromStop = (stop: number) =>
  stop < 1 ? 0 : Number((10 * 2 ** ((stop - 1) / 10)).toPrecision(2));

export interface FieldSpec {
  label: string;
  hint: ReactNode;
  unit?: string;
  // Large ranges move by doubling, so small values stay easy to set.
  scale?: "double" | "linear";
  min: number;
  // The slider ends here. A larger value can still be typed, up to `limit`.
  max: number;
  limit?: number;
  step?: number;
  // What zero is called when it switches the setting off.
  off?: string;
}

export function Field({
  label,
  hint,
  unit = "",
  scale = "linear",
  min,
  max,
  limit = max,
  step = 1,
  off,
  value,
  mixed = false,
  changed = false,
  onChange,
  onReset,
}: FieldSpec & {
  value: number;
  // The selected components have different values.
  mixed?: boolean;
  changed?: boolean;
  onChange: (value: number) => void;
  onReset?: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const set = (next: number) => onChange(Math.min(limit, Math.max(min, next)));
  const commit = () => {
    const next = Number(draft);
    if (draft?.trim() && Number.isFinite(next) && (mixed || next !== value)) {
      set(next);
    }
    setDraft(null);
  };
  const doubles = scale === "double";
  const isOff = !!off && value === 0 && !mixed;
  const shown = mixed ? "" : isOff ? off : value;
  const text = mixed ? "Mixed" : isOff ? off : `${value}${unit}`;
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 pt-1.5 leading-4.5">
          <span className="font-medium">{label}</span>
          {changed && onReset && (
            <button
              type="button"
              onClick={onReset}
              className="ml-2 text-xs text-primary hover:underline">
              Reset
            </button>
          )}
        </div>
        <label className="flex h-8 w-25 shrink-0 cursor-text items-center gap-1 rounded-lg border bg-(--well) px-2 has-focus-visible:border-primary">
          <input
            inputMode="decimal"
            aria-label={`${label}, exact value`}
            placeholder={mixed ? "Mixed" : undefined}
            value={draft ?? shown}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={(event) => {
              setDraft(mixed ? "" : String(value));
              const { target } = event;
              requestAnimationFrame(() => target.select());
            }}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") {
                event.stopPropagation();
                setDraft(null);
              }
            }}
            className="w-full min-w-0 bg-transparent text-right font-medium outline-none!"
          />
          {unit && !isOff && !mixed && (
            <span className="text-muted-foreground">{unit}</span>
          )}
        </label>
      </div>
      <Slider
        label={label}
        valueText={text}
        value={Math.min(doubles ? Math.round(toStop(value)) : value, doubles ? Math.round(toStop(max)) : max)}
        min={doubles ? (min ? 1 : 0) : min}
        max={doubles ? Math.round(toStop(max)) : max}
        step={doubles ? 1 : step}
        onChange={(next) => set(doubles ? fromStop(next) : next)}
        className="mt-1 w-full"
      />
      <p className="mt-0.5 text-xs leading-4 text-muted-foreground">{hint}</p>
    </div>
  );
}

export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | undefined;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
}) {
  const hint = options.find((option) => option.value === value)?.hint;
  return (
    <div>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex rounded-[10px] bg-(--track) p-0.5">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            onClick={() => onChange(option.value)}
            className="press h-8 flex-1 rounded-lg px-2 text-[13px] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground aria-checked:bg-(--raised) aria-checked:text-foreground aria-checked:shadow-sm">
            {option.label}
          </button>
        ))}
      </div>
      {hint && (
        <p className="mt-2 text-xs leading-4 text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

// A few figures in a row, largest first in importance.
export function Figures({
  items,
}: {
  items: { name: string; value: string; tone?: "hot" | "warm" }[];
}) {
  return (
    <dl
      className="grid gap-x-3"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map(({ name, value, tone }) => (
        <div key={name} className="min-w-0">
          <dd
            className="truncate text-lg leading-6 font-semibold tracking-tight"
            style={{ color: tone && `var(--${tone})` }}>
            {value}
          </dd>
          <dt className="truncate text-xs text-muted-foreground">{name}</dt>
        </div>
      ))}
    </dl>
  );
}
