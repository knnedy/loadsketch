"use client";

import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import {
  estimateNodeLatency,
  formatLatency,
  latencyTitle,
} from "@/lib/simulation/latency-display";
import type { NodeOverrides } from "@/lib/simulation/presets";
import type { SimNode } from "@/lib/simulation/types";
import { MAX_LABEL_LENGTH } from "@/lib/topology/limits";
import { Slider } from "../components/slider";
import { readingOf } from "../scene";
import { Tile } from "./canvas";
import { LoadChart } from "./chart";
import type { PlusPartNode } from "./system";
import { usePlusContext } from "./use-plus";

interface FieldSpec {
  key: "rps" | "capacity" | "instances" | "buffer" | "latencyMs" | "hitRatio";
  label: string;
  hint: string;
  unit: string;
  // Large ranges move by doubling, so small values stay easy to set.
  scale: "double" | "linear";
  min: number;
  max: number;
  factor?: number;
}

const fields: Record<FieldSpec["key"], FieldSpec> = {
  rps: { key: "rps", label: "Requests sent", hint: "Before any spike", unit: "/s", scale: "double", min: 10, max: 160000 },
  capacity: { key: "capacity", label: "Can handle", hint: "Per copy", unit: "/s", scale: "double", min: 10, max: 160000 },
  instances: { key: "instances", label: "Copies", hint: "Share the work equally", unit: "", scale: "linear", min: 1, max: 20 },
  buffer: { key: "buffer", label: "Can keep waiting", hint: "More than this is refused", unit: "", scale: "double", min: 0, max: 160000 },
  latencyMs: { key: "latencyMs", label: "Time per request", hint: "When it isn't busy", unit: "ms", scale: "linear", min: 1, max: 500 },
  hitRatio: { key: "hitRatio", label: "Answers itself", hint: "The rest goes to what's behind it", unit: "%", scale: "linear", min: 0, max: 100, factor: 100 },
};

function fieldsOf({ data }: PlusPartNode): FieldSpec[] {
  const { rps, capacity, instances, buffer, latencyMs, hitRatio } = fields;
  switch (data.preset) {
    case "client":
      return [rps];
    case "external":
      return [latencyMs];
    case "cache":
      return [capacity, instances, hitRatio, latencyMs];
    case "queue":
      return [{ ...capacity, label: "Delivers" }, buffer];
    default:
      return [capacity, instances, buffer, latencyMs];
  }
}

const toStop = (value: number) => (value < 10 ? 0 : Math.log2(value / 10) * 10 + 1);
const fromStop = (stop: number) =>
  stop < 1 ? 0 : Number((10 * 2 ** ((stop - 1) / 10)).toPrecision(2));

function Field({
  spec,
  config,
  onChange,
}: {
  spec: FieldSpec;
  config: SimNode;
  onChange: (config: NodeOverrides) => void;
}) {
  const { key, label, hint, unit, scale, min, max, factor = 1 } = spec;
  const value = Math.round(config[key] * factor * 10) / 10;
  const [draft, setDraft] = useState<string | null>(null);
  const set = (next: number) =>
    onChange({ [key]: Math.min(max, Math.max(min, next)) / factor });
  const commit = () => {
    const next = Number(draft);
    if (draft?.trim() && Number.isFinite(next) && next !== value) set(next);
    setDraft(null);
  };
  const doubles = scale === "double";
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-medium">{label}</span>
          <span className="block text-xs text-muted-foreground">{hint}</span>
        </span>
        <label className="flex h-8 w-24 shrink-0 items-center gap-1 rounded-lg border bg-(--canvas) px-2 has-focus-visible:border-primary">
          <input
            inputMode="decimal"
            aria-label={`${label}, exact value`}
            value={draft ?? value}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={(event) => event.target.select()}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") setDraft(null);
            }}
            className="w-full min-w-0 bg-transparent text-right font-medium outline-none!"
          />
          {unit && <span className="text-muted-foreground">{unit}</span>}
        </label>
      </div>
      <Slider
        label={label}
        valueText={`${value}${unit}`}
        value={doubles ? Math.round(toStop(value)) : value}
        min={doubles ? (min ? 1 : 0) : min}
        max={doubles ? Math.round(toStop(max)) : max}
        step={1}
        onChange={(next) => set(doubles ? fromStop(next) : next)}
        className="mt-0.5 w-full"
      />
    </div>
  );
}

export function Inspector({ node }: { node: PlusPartNode }) {
  const { run, frame, second, configure, rename, remove, select, fix, findings } =
    usePlusContext();
  const { id, data } = node;
  const config = run.configs.find((item) => item.id === id);
  const now = frame?.nodes[id];
  const reading = readingOf(data.preset, now);
  const latency = now ? estimateNodeLatency(now) : null;
  const failing =
    findings.problem?.id === id ||
    findings.notes.some((note) => note.id === id && note.tone === "hot");
  if (!config) return null;

  const source = data.preset === "client";
  const queue = data.preset === "queue";
  const facts = [
    [source ? "Sending" : "Arriving", reading.rate],
    ...(source || !Number.isFinite(config.capacity)
      ? []
      : [["Busy", `${Math.round((reading.load ?? 0) * 100)}%`]]),
    ...(config.buffer && now ? [["Waiting", formatRateCompact(now.queue)]] : []),
    ...(now && now.dropped + now.timedOut >= 0.5
      ? [["Losing", `${formatRateCompact(now.dropped + now.timedOut)}/s`]]
      : []),
  ];

  return (
    <div className="flex min-h-0 flex-col text-[13px] leading-4.5">
      <header className="flex items-center gap-2.5 p-4 pb-3">
        <Tile icon={data.icon} kind={data.kind} size={36} />
        <div className="min-w-0 flex-1">
          <input
            aria-label="Name"
            defaultValue={data.label}
            maxLength={MAX_LABEL_LENGTH}
            onBlur={(event) => {
              const label = event.target.value.trim();
              if (!label) event.target.value = data.label;
              else if (label !== data.label) rename(id, label);
            }}
            onKeyDown={(event) =>
              event.key === "Enter" && event.currentTarget.blur()
            }
            className="-ml-1 w-full truncate rounded bg-transparent px-1 text-sm font-semibold hover:bg-(--hover)"
          />
          <div className="text-xs text-muted-foreground">{data.type}</div>
        </div>
        <button
          type="button"
          aria-label="Close settings"
          onClick={() => select(null)}
          className="press -mr-1.5 grid size-8 shrink-0 place-items-center self-start rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          <X className="size-4" />
        </button>
      </header>
      <div className="min-h-0 space-y-4 overflow-y-auto px-4 pb-4">
        {run.frames.length > 0 && (
          <figure>
            <LoadChart
              id={id}
              frames={run.frames}
              config={config}
              second={second}
              className="h-16"
            />
            <figcaption className="mt-2 text-xs text-muted-foreground">
              {queue
                ? "Requests waiting"
                : source
                  ? "Requests sent"
                  : "Requests arriving"}{" "}
              over the run
              {!source && Number.isFinite(config.capacity) && !queue
                ? ". Red is more than it can handle."
                : "."}
            </figcaption>
          </figure>
        )}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5" data-health={reading.health}>
          {facts.map(([name, value]) => (
            <div key={name} className="flex justify-between">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className={`font-medium ${name === "Losing" ? "text-(--hot)" : ""}`}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
        {latency && (
          <div title={latencyTitle(latency)}>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Typical response</span>
              <span className="font-medium">{formatLatency(latency.p50)}</span>
            </div>
            <div className="mt-1.5 flex justify-between">
              <span className="text-muted-foreground">Slowest 1% (p99)</span>
              <span className="font-medium">{formatLatency(latency.p99)}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Estimated, with everything it calls
            </p>
          </div>
        )}
        {failing && (
          <button
            type="button"
            onClick={() => fix(id)}
            className="press h-9 w-full rounded-lg bg-primary font-medium text-primary-foreground hover:opacity-90">
            Find the right size
          </button>
        )}
        <div className="space-y-4 border-t pt-4">
          {fieldsOf(node).map((spec) => (
            <Field
              key={spec.key}
              spec={spec}
              config={config}
              onChange={(change) => configure(id, change)}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => remove(id)}
          className="press -ml-2 flex h-8 items-center gap-2 rounded-lg px-2 text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          <Trash2 className="size-3.5" />
          Remove from diagram
        </button>
      </div>
    </div>
  );
}
