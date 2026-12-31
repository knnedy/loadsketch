"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { Switch } from "@base-ui/react/switch";
import { Minus, Plus } from "lucide-react";
import { Slider } from "./slider";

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
  // Gives the setting a switch. This is its value when first turned on.
  start?: number;
  // Small counts go up and down by one instead of along a slider.
  counts?: boolean;
}

interface NumberBoxProps {
  label: string;
  value: number;
  unit?: string;
  off?: string;
  mixed?: boolean;
  onChange: (value: number) => void;
  className: string;
  centred?: boolean;
}

function NumberBox({
  label,
  value,
  unit,
  off,
  mixed = false,
  onChange,
  className,
  centred = false,
}: NumberBoxProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const isOff = !!off && value === 0 && !mixed;
  const shown = mixed ? "" : isOff ? off : value.toLocaleString("en");
  const commit = () => {
    const next = Number(draft?.replaceAll(",", ""));
    if (draft?.trim() && Number.isFinite(next) && (mixed || next !== value)) {
      onChange(next);
    }
    setDraft(null);
  };
  return (
    <label className={`flex h-8 shrink-0 cursor-text items-center gap-1 ${className}`}>
      <input
        inputMode="decimal"
        aria-label={`${label}, exact value`}
        placeholder={mixed ? "Mixed" : undefined}
        value={draft ?? shown}
        // A long number makes its box wider, so none of it is cut off.
        style={centred ? undefined : { minWidth: `${shown.length}ch` }}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => {
          setDraft(isOff ? "0" : String(shown));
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
        className={`${centred ? "w-full" : "w-0 flex-1"} min-w-0 bg-transparent font-semibold outline-none! ${centred ? "text-center" : "text-right"}`}
      />
      {unit && !isOff && !mixed && <span className="text-muted-foreground">{unit}</span>}
    </label>
  );
}

const boxed =
  "min-w-24 rounded-lg border border-(--field) bg-(--well) px-2.5 hover:border-muted-foreground has-focus-visible:border-primary";

export function Counter({
  low,
  high,
  ...box
}: Omit<NumberBoxProps, "className"> & { low: number; high: number }) {
  const { label, value, mixed, onChange } = box;
  const button =
    "press grid size-8 shrink-0 place-items-center text-muted-foreground hover:bg-(--hover) hover:text-foreground focus-visible:-outline-offset-2! disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-3.5";
  return (
    <div className="flex h-8.5 w-31 shrink-0 items-center overflow-hidden rounded-lg border border-(--field) bg-(--well) has-[input:focus-visible]:border-primary">
      <button
        type="button"
        aria-label={`${label}, one less`}
        disabled={!mixed && value <= low}
        onClick={() => onChange(value - 1)}
        className={button}>
        <Minus />
      </button>
      <NumberBox {...box} centred className="min-w-0 flex-1 shrink!" />
      <button
        type="button"
        aria-label={`${label}, one more`}
        disabled={!mixed && value >= high}
        onClick={() => onChange(value + 1)}
        className={button}>
        <Plus />
      </button>
    </div>
  );
}

function OnOff({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <Switch.Root aria-label={label} checked={on} onCheckedChange={(next) => onChange(next)} className="switch">
      <Switch.Thumb className="switch-thumb" />
    </Switch.Root>
  );
}

export function Toggle({ hint, ...rest }: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="leading-4.5 font-medium">{rest.label}</p>
        <p className="mt-0.5 text-xs leading-4.5 text-muted-foreground">{hint}</p>
      </div>
      <OnOff {...rest} />
    </div>
  );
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
  start,
  counts = false,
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
  const switched = start !== undefined;
  const on = !switched || value > 0;
  // Only the switch turns it off, so a drag to the end never hides the slider.
  const low = switched ? Math.max(step, min) : min;
  const set = (next: number) => onChange(Math.min(limit, Math.max(low, next)));
  const doubles = scale === "double";
  const isOff = !!off && value === 0;
  const text = mixed ? "Mixed" : isOff ? off : `${value.toLocaleString("en")}${unit}`;
  const box = { label, value, unit, off, mixed, onChange: set };
  const slider = (
    <Slider
      label={label}
      valueText={text}
      value={Math.min(doubles ? Math.round(toStop(value)) : value, doubles ? Math.round(toStop(max)) : max)}
      min={doubles ? (low ? 1 : 0) : low}
      max={doubles ? Math.round(toStop(max)) : max}
      step={doubles ? 1 : step}
      onChange={(next) => set(doubles ? fromStop(next) : next)}
      className="w-full min-w-0"
    />
  );
  return (
    <div>
      <div className="flex min-h-8 items-center justify-between gap-3">
        <div className="min-w-0 flex-1 leading-4.5">
          <span className="font-medium">{label}</span>
          {changed && onReset && (
            <button
              type="button"
              aria-label={`Reset ${label}`}
              onClick={onReset}
              className="relative ml-2 text-xs text-primary after:absolute after:-inset-2 hover:underline">
              Reset
            </button>
          )}
        </div>
        {switched ? (
          <OnOff label={label} on={on} onChange={(next) => onChange(next ? start : 0)} />
        ) : counts ? (
          <Counter {...box} low={low} high={limit} />
        ) : (
          <NumberBox {...box} className={boxed} />
        )}
      </div>
      {!counts && on && (
        <div className="mt-1 mb-0.5 flex items-center gap-3">
          {slider}
          {switched && <NumberBox {...box} className={boxed} />}
        </div>
      )}
      <p className="text-xs leading-4.5 text-pretty text-muted-foreground">{hint}</p>
    </div>
  );
}

const written =
  "w-full rounded-lg border border-(--field) bg-(--well) px-3 text-base transition-colors hover:border-muted-foreground focus-visible:-outline-offset-1! sm:text-sm";

export function TextField({
  label,
  optional = false,
  ...props
}: ComponentProps<"input"> & { label: string; optional?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-medium">
        {label}
        {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </span>
      <input
        {...props}
        className={`h-10 ${written}`}
      />
    </label>
  );
}

export function TextArea({ label, ...props }: ComponentProps<"textarea"> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-medium">{label}</span>
      <textarea {...props} className={`block resize-none py-2 leading-5 [scrollbar-width:thin] ${written}`} />
    </label>
  );
}
