"use client";

import { useMemo } from "react";
import { Icon } from "@iconify/react";
import { X } from "lucide-react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import {
  estimateNodeLatency,
  formatLatency,
} from "@/lib/simulation/latency-display";
import type { NodeOverrides } from "@/lib/simulation/presets";
import type { Frame, SimNode } from "@/lib/simulation/types";
import { machineOf, readingOf } from "../reading";
import { clock, healthOf, slotsOf, type SceneNode } from "../scene";
import { Fader } from "./fader";
import { Machine } from "./machine";

const CHART = { width: 268, height: 56 };

interface Control {
  key: "capacity" | "instances" | "buffer" | "hitRatio" | "latencyMs" | "rps";
  label: string;
  min: number;
  max: number;
  step: number;
  show: (value: number) => string;
}

const whole = (unit: string) => (value: number) =>
  `${Math.round(value).toLocaleString("en")}${unit}`;

function controlsFor(node: SceneNode): Control[] {
  if (node.preset === "client") {
    return [
      { key: "rps", label: "Traffic", min: 100, max: 6000, step: 100, show: whole("/s") },
    ];
  }
  const base = node.config.capacity ?? 5000;
  const top = Math.max(1000, base * 3);
  const controls: Control[] = [
    { key: "capacity", label: "Capacity", min: 50, max: top, step: 50, show: whole("/s") },
    { key: "instances", label: "Instances", min: 1, max: 6, step: 1, show: whole("") },
    { key: "latencyMs", label: "Time per request", min: 1, max: 100, step: 1, show: whole(" ms") },
    { key: "buffer", label: "Waiting line", min: 0, max: 5000, step: 100, show: whole("") },
  ];
  if (node.preset === "cache") {
    controls.splice(1, 0, {
      key: "hitRatio",
      label: "Answered from cache",
      min: 0,
      max: 1,
      step: 0.05,
      show: (value) => `${Math.round(value * 100)}%`,
    });
  }
  return controls;
}

function Chart({
  title,
  value,
  values,
  second,
  limit,
  hot,
}: {
  title: string;
  value: string;
  values: number[];
  second: number;
  limit?: number;
  hot: (index: number) => boolean;
}) {
  const { area, line, limitY, bad } = useMemo(() => {
    const peak = Math.max(1, limit ?? 0, ...values) * 1.12;
    const x = (i: number) => (i / (values.length - 1)) * CHART.width;
    const y = (v: number) => CHART.height - (v / peak) * CHART.height;
    const points = values.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`);
    const stretches: [number, number][] = [];
    values.forEach((_, i) => {
      if (!hot(i)) return;
      const last = stretches.at(-1);
      if (last && last[1] === i) last[1] = i + 1;
      else stretches.push([i, i + 1]);
    });
    return {
      line: `M${points.join("L")}`,
      area: `M0 ${CHART.height}L${points.join("L")}L${CHART.width} ${CHART.height}Z`,
      limitY: limit ? y(limit) : null,
      bad: stretches.map(([from, to]) => [x(from), x(to) - x(from)]),
    };
  }, [values, limit, hot]);
  const head = (second / values.length) * CHART.width;

  return (
    <figure>
      <figcaption className="flex items-baseline justify-between text-[12.5px]">
        <span className="text-muted-foreground">{title}</span>
        <span className="font-medium">{value}</span>
      </figcaption>
      <svg
        aria-hidden
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        className="mt-1.5 block w-full overflow-visible">
        {bad.map(([x, width]) => (
          <rect
            key={x}
            x={x}
            y={0}
            width={width}
            height={CHART.height}
            fill="var(--hot)"
            opacity={0.13}
          />
        ))}
        <path d={area} fill="var(--foreground)" opacity={0.08} />
        <path
          d={line}
          fill="none"
          stroke="var(--foreground)"
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        {limitY !== null && (
          <path
            d={`M0 ${limitY}H${CHART.width}`}
            stroke="var(--hot)"
            strokeDasharray="2 4"
            strokeLinecap="round"
          />
        )}
        <path
          d={`M${head} -3V${CHART.height}`}
          stroke="var(--foreground)"
          strokeWidth={1.5}
          strokeLinecap="round"
        />
      </svg>
    </figure>
  );
}

export function Inspector({
  node,
  config,
  frames,
  second,
  moving,
  onChange,
  onClose,
}: {
  node: SceneNode;
  config: SimNode;
  frames: Frame[];
  second: number;
  moving: boolean;
  onChange: (change: NodeOverrides) => void;
  onClose: () => void;
}) {
  const now = frames[second - 1].nodes[node.id];
  const arriving = useMemo(
    () => frames.map((frame) => frame.nodes[node.id].offered),
    [frames, node.id],
  );
  const waiting = useMemo(
    () => frames.map((frame) => frame.nodes[node.id].queue),
    [frames, node.id],
  );
  const hot = useMemo(() => {
    const flags = frames.map((f) => healthOf(f.nodes[node.id]) === "hot");
    return (index: number) => flags[index];
  }, [frames, node.id]);
  const limit = config.capacity * config.instances;
  const latency = estimateNodeLatency(now);
  const slots = slotsOf(config);

  return (
    <aside
      aria-label={`${node.label} settings`}
      className="floating enter absolute top-3 right-3 bottom-3 z-20 hidden w-[300px] flex-col overflow-y-auto rounded-2xl p-4 [scrollbar-width:none] md:flex">
      <header className="flex items-center gap-2.5">
        <Icon icon={node.icon} className="size-5" />
        <h2 className="text-[15px] font-medium">{node.label}</h2>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="press ml-auto grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground">
          <X className="size-4" />
        </button>
      </header>
      <div className="mt-3.5">
        <Machine
          kind={machineOf[node.preset]}
          reading={readingOf(config, frames.slice(Math.max(0, second - 40), second))}
          width={268}
          height={116}
          moving={moving}
        />
      </div>
      {slots > 0 && (
        <p className="mt-3 text-[13px] leading-5 text-muted-foreground">
          Works on{" "}
          <b className="font-medium text-foreground">
            {slots.toLocaleString("en")}{" "}
            {slots === 1 ? "request" : "requests"}
          </b>{" "}
          at a time, {config.latencyMs} ms each.
        </p>
      )}

      <div className="mt-4 space-y-2.5">
        {controlsFor(node).map((control) => (
          <div key={control.key}>
            <div className="flex items-baseline justify-between text-[12.5px]">
              <span className="text-muted-foreground">{control.label}</span>
              <span className="font-medium">
                {control.show(config[control.key])}
              </span>
            </div>
            <Fader
              label={control.label}
              valueText={control.show(config[control.key])}
              value={config[control.key]}
              min={control.min}
              max={control.max}
              step={control.step}
              onChange={(value) => onChange({ [control.key]: value })}
              className="mt-0.5 w-full"
            />
          </div>
        ))}
      </div>

      <div className="mt-5 space-y-4">
        <Chart
          title={node.preset === "client" ? "Sent" : "Arriving"}
          value={`${formatRateCompact(now.offered)}/s`}
          values={arriving}
          second={second}
          limit={Number.isFinite(limit) ? limit : undefined}
          hot={hot}
        />
        {config.buffer > 0 && (
          <Chart
            title="Waiting"
            value={formatRateCompact(now.queue)}
            values={waiting}
            second={second}
            limit={config.buffer}
            hot={hot}
          />
        )}
      </div>

      <footer className="mt-auto pt-5 text-xs leading-4.5 text-muted-foreground">
        {latency && (
          <p>
            At {clock(second)}, a request usually takes{" "}
            {formatLatency(latency.p50)} from here on
            {latency.p99 > latency.p50 * 1.1 &&
              `, and the slowest 1% over ${formatLatency(latency.p99)}`}
            . Estimated.
          </p>
        )}
      </footer>
    </aside>
  );
}
