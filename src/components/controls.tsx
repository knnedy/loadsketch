"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

export { button, primary, secondary } from "./buttons";
export { Counter, Field, TextArea, TextField, Toggle, type FieldSpec } from "./field";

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
          <h3 className="text-sm font-semibold">{title}</h3>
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
        className="flex h-11 w-full items-center gap-2 px-4 text-left text-sm font-semibold hover:bg-(--hover) focus-visible:-outline-offset-2!">
        <ChevronRight
          aria-hidden
          className={`size-4 text-muted-foreground transition-transform duration-(--quick) motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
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
        className="flex rounded-lg bg-(--slot) p-0.5">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            onClick={() => onChange(option.value)}
            className="press h-8 flex-1 rounded-lg px-2 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground aria-checked:bg-(--slot-on) aria-checked:text-foreground aria-checked:shadow-knob">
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

// For a choice with consequences: what each answer means is there to compare.
export function Options<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | undefined;
  options: { value: T; label: string; hint: string }[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="space-y-2">
      {options.map((option) => (
        <label
          key={option.value}
          className="group/option relative flex cursor-pointer gap-2.5 rounded-lg border p-3 transition-colors duration-(--quick) hover:bg-(--hover) has-checked:border-primary has-checked:bg-primary/6 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
          <input
            type="radio"
            name={name}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          <span
            aria-hidden
            className="mt-px grid size-4 shrink-0 place-items-center rounded-full border-[1.5px] border-(--line) group-has-checked/option:border-[5px] group-has-checked/option:border-primary"
          />
          <span className="min-w-0">
            <span className="block leading-4.5 font-medium">{option.label}</span>
            <span className="mt-0.5 block text-xs leading-4.5 text-pretty text-muted-foreground">
              {option.hint}
            </span>
          </span>
        </label>
      ))}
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
      className={`flex ${items.length > 2 ? "justify-between gap-3" : "gap-10"}`}>
      {items.map(({ name, value, tone }) => (
        <div key={name} className="min-w-0">
          <dd
            className="truncate text-xl leading-6 font-semibold tracking-tight"
            style={{ color: tone && `var(--${tone})` }}>
            {value}
          </dd>
          <dt className="truncate text-xs text-muted-foreground">{name}</dt>
        </div>
      ))}
    </dl>
  );
}
