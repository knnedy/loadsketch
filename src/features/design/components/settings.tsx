"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { readingOf } from "../scene";
import { useEditorContext } from "../use-editor";
import { Slider } from "./slider";

// What a component is doing, and the one setting that changes it most.
export function Settings({
  id,
  title = true,
  wide = false,
}: {
  id: string;
  title?: boolean;
  wide?: boolean;
}) {
  const { nodes, run, frame, configure, fix, select } = useEditorContext();
  const [stuck, setStuck] = useState(false);
  const node = nodes.find((item) => item.id === id);
  const config = run.configs.find((item) => item.id === id);
  if (!node || !config) return null;

  const { preset, label } = node.data;
  const now = frame?.nodes[id];
  const source = preset === "client";
  const value = source ? config.rps : config.capacity;
  const broken = run.summary?.nodes.some(
    (item) => item.id === id && item.firstRefusedAt !== null,
  );
  const { health, value: status } = readingOf(preset, now);
  const facts = source
    ? [["Sending", `${formatRateCompact(now?.offered ?? 0)}/s`]]
    : [
        ["Arriving", `${formatRateCompact(now?.offered ?? 0)}/s`],
        ["Status", status || "Not in use"],
      ];
  // Doubling per stop keeps small and very large values on one slider.
  const stops = Math.log2(value / 10) * 10;

  return (
    <div className="text-[13px]">
      {title && (
        <div className="-mt-1 mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold">{label}</h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={() => select(null)}
            className="press -mr-1.5 grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-(--hover) hover:text-foreground">
            <X className="size-4" />
          </button>
        </div>
      )}
      <div className={wide ? "grid grid-cols-2 gap-8" : "space-y-4"}>
        <dl className="space-y-1.5">
          {facts.map(([name, text]) => (
            <div key={name} className="flex justify-between">
              <dt className="text-muted-foreground">{name}</dt>
              <dd
                data-health={name === "Status" ? health : undefined}
                className={
                  name === "Status" && health !== "fine" && health !== "idle"
                    ? "font-medium text-(--health-text)"
                    : "font-medium"
                }>
                {text}
              </dd>
            </div>
          ))}
        </dl>
        <div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              {source ? "Traffic" : "Can handle"}
            </span>
            <span className="font-medium">{formatRateCompact(value)}/s</span>
          </div>
          <Slider
            label={source ? "Traffic" : "Capacity"}
            valueText={`${Math.round(value)} requests a second`}
            value={Math.round(stops)}
            min={0}
            max={140}
            step={1}
            onChange={(stop) => {
              const next = Number((10 * 2 ** (stop / 10)).toPrecision(2));
              configure(id, source ? { rps: next } : { capacity: next });
              setStuck(false);
            }}
            className="mt-1 w-full"
          />
        </div>
      </div>
      {broken && !source && (
        <button
          type="button"
          onClick={() => setStuck(fix(id) === null)}
          className="press mt-3 h-9 w-full rounded-lg bg-primary font-medium text-primary-foreground hover:opacity-90">
          Find the right size
        </button>
      )}
      {stuck && (
        <p role="status" className="mt-2 text-muted-foreground">
          More capacity alone doesn&apos;t fix this one.
        </p>
      )}
    </div>
  );
}
