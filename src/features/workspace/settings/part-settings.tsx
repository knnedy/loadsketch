"use client";

import type { ReactNode } from "react";
import { Power, PowerOff } from "lucide-react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { NodeConfigPatch } from "@/features/diagram/store/types";
import { LoadChart } from "@/features/run/components/load-chart";
import { useNow, useRun } from "@/features/run/run-provider";
import { useFix } from "@/features/run/use-run-actions";
import { formatRateCompact } from "@/lib/simulation/capacity";
import {
  estimateNodeLatency,
  formatLatency,
  latencyTitle,
} from "@/lib/simulation/latency-display";
import type { PresetKey } from "@/lib/simulation/presets";
import { baseOf, profileFor } from "@/lib/simulation/profiles";
import type { SimNode } from "@/lib/simulation/types";
import type { TopologyNodeData } from "@/lib/topology/types";
import { lookOf } from "@/lib/topology/kinds";
import { clock, limitOf, perSecond, readingOf } from "@/lib/simulation/recording";
import { SECONDS } from "@/lib/simulation/run-settings";
import {
  Choice,
  Disclosure,
  Field,
  Figures,
  primary,
  secondary,
  Section,
  type FieldSpec,
} from "@/components/controls";

export type Key =
  | "rps"
  | "capacity"
  | "instances"
  | "hitRatio"
  | "buffer"
  | "timeoutMs"
  | "rateLimit"
  | "rateBurst"
  | "latencyMs"
  | "failRate"
  | "maxInstances"
  | "targetBusy"
  | "startupS"
  | "quietS";

const MANY = 1_000_000_000;

export const specs: Record<Key, FieldSpec & { factor?: number }> = {
  rps: { label: "Requests sent", hint: "Before any change in traffic.", unit: "/s", scale: "double", min: 0, max: 160000, limit: MANY },
  capacity: { label: "Can handle", hint: "Requests each copy finishes per second.", unit: "/s", scale: "double", min: 1, max: 160000, limit: MANY },
  instances: { label: "Copies", hint: "They share the work equally.", min: 1, max: 20, limit: 10000 },
  hitRatio: { label: "Answers itself", hint: "The rest goes on to what's behind it.", unit: "%", min: 0, max: 100, factor: 100 },
  buffer: { label: "Can keep waiting", hint: "Past this, requests are refused.", scale: "double", min: 0, max: 160000, limit: MANY, off: "None" },
  timeoutMs: { label: "Gives up after", hint: "Requests that wait longer than this fail.", unit: "ms", scale: "double", min: 0, max: 60000, off: "Never" },
  rateLimit: { label: "Rate limit", hint: "Refuses anything above this, before it takes up room.", unit: "/s", scale: "double", min: 0, max: 160000, limit: MANY, off: "Off" },
  rateBurst: { label: "Burst", hint: "Requests let through at once after a quiet moment.", scale: "double", min: 0, max: 160000, limit: MANY, off: "Auto" },
  maxInstances: { label: "At most", hint: "It never adds more than this.", min: 1, max: 50, limit: 10000 },
  startupS: { label: "New copy ready after", hint: "Until then it doesn't help.", unit: "s", min: 0, max: 120, step: 5, limit: 600 },
  targetBusy: { label: "Keeps copies busy", hint: "Adds copies above this, and removes them below it.", unit: "%", min: 10, max: 100, step: 5, factor: 100 },
  quietS: { label: "Removes extras after", hint: "How long it has to be quiet first.", unit: "s", min: 0, max: 300, step: 15, limit: 3600 },
  latencyMs: { label: "Time per request", hint: "When it isn't busy.", unit: "ms", min: 0, max: 500, limit: 600000 },
  failRate: { label: "Fails anyway", hint: "Requests that fail however busy it is.", unit: "%", min: 0, max: 100, step: 0.5, factor: 100 },
};

const HOW_MANY = { label: "How many", hint: "They share the work equally." };
const LEAST = { label: "At least", hint: "It starts with these, and they always run." };

const main: Record<PresetKey, Key[]> = {
  client: ["rps"],
  cache: ["capacity", "instances", "hitRatio"],
  loadBalancer: ["capacity", "instances"],
  gateway: ["capacity", "instances", "rateLimit"],
  compute: ["capacity", "latencyMs"],
  database: ["capacity", "instances", "buffer"],
  queue: ["capacity", "instances", "buffer"],
  external: ["latencyMs", "failRate"],
};
const every: Key[] = ["buffer", "timeoutMs", "rateLimit", "rateBurst", "latencyMs", "failRate"];

// A published rate limit is the first thing to know about a service.
const mainOf = (preset: PresetKey, base: SimNode) =>
  base.rateLimit > 0 && !main[preset].includes("rateLimit")
    ? [...main[preset], "rateLimit" as const]
    : main[preset];

function moreOf(preset: PresetKey, data: TopologyNodeData, base: SimNode) {
  if (preset === "client") return [];
  const growing: Key[] = data.maxInstances ? ["targetBusy", "quietS"] : [];
  return [...growing, ...every].filter((key) => {
    if (mainOf(preset, base).includes(key)) return false;
    if (key === "rateBurst") return !!(data.rateLimit ?? base.rateLimit);
    if (preset === "external") return key === "rateLimit";
    if (preset === "queue") return key !== "latencyMs";
    // Nothing waits without a waiting line, so nothing can give up.
    if (key === "timeoutMs") return !!(data.buffer ?? base.buffer);
    return true;
  });
}

function specOf(key: Key, preset: PresetKey) {
  const spec = specs[key];
  if (preset !== "queue") return spec;
  if (key === "capacity") return { ...spec, label: "Can pass on", hint: "Messages each copy sends out per second, if there is room for them." };
  if (key === "instances") return { ...spec, label: "Copies", hint: "Also called brokers, shards or partitions." };
  if (key === "timeoutMs") return { ...spec, label: "Drops after", hint: "Older messages are thrown away without telling anyone." };
  return spec;
}

const KUBERNETES =
  "https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/";
const FIRST_MOST = 10;

// A fixed number of copies, or one that follows the traffic.
function Copies({
  fields,
  least,
  automatic,
  onChange,
}: {
  fields: (keys: Key[]) => ReactNode;
  least: number;
  automatic: boolean;
  onChange: (patch: NodeConfigPatch) => void;
}) {
  return (
    <Section title="Copies">
      <Choice
        label="Number of copies"
        value={automatic ? "automatic" : "fixed"}
        options={[
          { value: "fixed", label: "Fixed", hint: "Always the same number." },
          { value: "automatic", label: "Automatic", hint: "Adds copies when they get busy, and removes them when it's quiet." },
        ]}
        onChange={(next) =>
          onChange(
            next === "automatic"
              ? { maxInstances: Math.max(FIRST_MOST, least) }
              : { maxInstances: undefined, targetBusy: undefined, startupS: undefined, quietS: undefined },
          )
        }
      />
      {fields(automatic ? ["instances", "maxInstances", "startupS"] : ["instances"])}
      {automatic && (
        <p className="text-xs leading-4.5 text-pretty text-muted-foreground">
          It checks every 15 seconds and at most doubles, or adds 4 if that is more, like Kubernetes.{" "}
          <a href={KUBERNETES} target="_blank" rel="noreferrer" className="whitespace-nowrap text-primary hover:underline">
            Read it<span className="sr-only"> (opens in a new tab)</span>
          </a>{" "}
          The times and how busy it keeps them are our estimates.
        </p>
      )}
    </Section>
  );
}

// Where the numbers come from before anyone changes them.
function Origin({ data }: { data: TopologyNodeData }) {
  const { estimate, source } = profileFor(data.componentId, data.category);
  return (
    <Section title="Where these numbers come from">
      <div className="space-y-1.5 text-xs leading-4.5 text-pretty text-muted-foreground">
        {source && (
          <p>
            <span className="text-foreground">
              {source.basis === "limit" ? "Published limit:" : "The maker's own test:"}
            </span>{" "}
            {source.says}{" "}
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="whitespace-nowrap text-primary hover:underline">
              Read it<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        )}
        <p>
          <span className="text-foreground">Our estimate:</span> {estimate}
        </p>
      </div>
    </Section>
  );
}

function OutageControls({ id, name }: { id: string; name: string }) {
  const outage = useRun((s) => s.outages.find((item) => item.id === id));
  const takeDown = useRun((s) => s.takeDown);
  const bringBack = useRun((s) => s.bringBack);
  const changeOutage = useRun((s) => s.changeOutage);
  if (!outage) {
    return (
      <Section title="What if it fails?">
        <button type="button" onClick={() => takeDown(id)} className={`${secondary} w-full`}>
          <PowerOff />
          Take {name} down for a minute
        </button>
      </Section>
    );
  }
  const { from, until } = outage;
  const length = until - from;
  return (
    <Section title="Taken down" aside={`${clock(from)} to ${clock(until)}`}>
      <Field
        label="Goes down at"
        hint={`${clock(from)} into the run.`}
        unit="s"
        min={0}
        max={SECONDS - 5}
        step={5}
        value={from}
        onChange={(next) =>
          changeOutage({ id, from: next, until: Math.min(SECONDS, next + length) })
        }
      />
      <Field
        label="Stays down for"
        hint={until === SECONDS ? "It doesn't come back in this run." : `Back at ${clock(until)}.`}
        unit="s"
        min={5}
        max={SECONDS - from}
        step={5}
        value={length}
        onChange={(next) => changeOutage({ id, from, until: from + next })}
      />
      <button type="button" onClick={() => bringBack(id)} className={`${secondary} w-full`}>
        <Power />
        Bring it back
      </button>
    </Section>
  );
}

export function PartSettings({ id, data }: { id: string; data: TopologyNodeData }) {
  const update = useTopologyStore((s) => s.updateNodeConfig);
  const run = useRun((s) => s.run);
  const firstToBreak = useRun((s) => s.findings.problem?.id === id);
  const fixing = useRun((s) => s.fixing !== null);
  const showRun = useTopologyStore((s) => s.showRun);
  const running = useTopologyStore((s) => s.running);
  const { edit } = useDiagram();
  const fix = useFix();
  const { config, now } = useNow(id);
  const { preset } = lookOf(data);
  const base = baseOf(data.componentId, data.category);
  const source = preset === "client";
  const more = moreOf(preset, data, base);
  const changed = more.filter((key) => data[key] !== undefined);

  const set = (key: Key, patch: NodeConfigPatch) =>
    edit(`${id}:${key}`, () => update(id, patch));
  const fields = (keys: Key[]) =>
    keys.map((key) => {
      const { factor = 1, ...spec } = {
        ...specOf(key, preset),
        ...(key === "instances" && preset === "compute" && (data.maxInstances ? LEAST : HOW_MANY)),
      };
      const value = Math.round((data[key] ?? base[key]) * factor * 10) / 10;
      return (
        <Field
          key={key}
          {...spec}
          value={value}
          changed={key === "maxInstances" ? data[key] !== FIRST_MOST : data[key] !== undefined}
          onChange={(next) => {
            const raw = next / factor;
            set(key, {
              [key]: raw === base[key] ? undefined : raw,
              // The least never passes the most, whichever one is moved.
              ...(key === "instances" && data.maxInstances && raw > data.maxInstances && { maxInstances: raw }),
              ...(key === "maxInstances" && raw < (data.instances ?? base.instances) && { instances: raw }),
            });
          }}
          onReset={() =>
            set(key, {
              [key]: key === "maxInstances" ? Math.max(FIRST_MOST, data.instances ?? base.instances) : undefined,
              ...(key === "rateLimit" && { rateBurst: undefined }),
            })
          }
        />
      );
    });

  const reading = config ? readingOf(config, now) : null;
  const latency = now && !now.down ? estimateNodeLatency(now) : null;
  const limited = !!config && !source && Number.isFinite(limitOf(config));
  const lost = now ? now.dropped + now.timedOut : 0;
  const waiting = !!config?.buffer;
  const summary = run.summary?.nodes.find((node) => node.id === id);
  const tooSmall =
    limited &&
    !!summary &&
    summary.firstRefusedAt !== null &&
    summary.peakUtilization > 0.99 &&
    // The run below already says this about the first thing to break.
    !(showRun && firstToBreak);

  return (
    <>
      {config && run.frames.length > 0 && (
        <div className="p-4">
          <LoadChart frames={run.frames} config={config} className="h-20" />
          <p className="mt-2 mb-3.5 text-xs text-muted-foreground">
            {preset === "queue"
              ? "Waiting over the run"
              : source
                ? "Sent over the run"
                : "Arriving over the run"}
            {limited && preset !== "queue" && ". The dashed line is its limit"}
            {limited && !!now?.copies && ", which moves with its copies"}
          </p>
          <Figures
            items={[
              { name: source ? "Sending" : "Arriving", value: perSecond(now?.offered ?? 0) },
              ...(now?.down
                ? [{ name: "Right now", value: "Down", tone: "hot" as const }]
                : lost >= 0.5
                  ? [{ name: "Losing", value: perSecond(lost), tone: "hot" as const }]
                  : limited
                    ? [
                        {
                          name: "Busy",
                          value: `${Math.round(Math.min(1, now?.utilization ?? 0) * 100)}%`,
                          tone: reading?.health === "warm" ? ("warm" as const) : undefined,
                        },
                      ]
                    : []),
              ...(waiting
                ? [{ name: "Waiting", value: formatRateCompact(now?.queue ?? 0) }]
                : []),
              ...(latency
                ? [{ name: "Slowest 1%", value: formatLatency(latency.p99) }]
                : []),
            ]}
          />
          {!!now?.copies && (
            <p className="mt-2 text-xs">
              {now.copies === 1 ? "1 copy" : `${now.copies} copies`} running
              {!!now.starting && `, ${now.starting} more starting`}.
            </p>
          )}
          {latency && (
            <p title={latencyTitle(latency)} className="mt-2 text-xs text-muted-foreground">
              Typical answer {formatLatency(latency.p50)}, estimated with
              everything it calls.
            </p>
          )}
          {tooSmall && (
            <div className="mt-4 rounded-[10px] bg-(--hot-tint) p-3">
              <p className="text-[13px] leading-4.5">
                It gets more than it can handle in this run.
              </p>
              <button type="button" disabled={fixing} onClick={() => void fix(id)} className={`${primary} mt-3 w-full disabled:opacity-60`}>
                {fixing ? "Finding the right size" : "Find the right size"}
              </button>
            </div>
          )}
        </div>
      )}
      <Section>{fields(mainOf(preset, base))}</Section>
      {preset === "compute" && (
        <Copies
          fields={fields}
          least={data.instances ?? base.instances}
          automatic={!!data.maxInstances}
          onChange={(patch) => set("maxInstances", patch)}
        />
      )}
      {!source && <Origin data={data} />}
      {(source || preset === "loadBalancer" || preset === "compute" || preset === "gateway") && (
        <Section title="Sends each request to">
          <Choice
            label="Where requests go"
            value={data.fanout ?? base.fanout}
            options={[
              { value: "all", label: "Every link", hint: "Like a server that calls a cache and a payment service." },
              { value: "split", label: "One of them", hint: "Like a load balancer. Each link's weight sets its part." },
            ]}
            onChange={(fanout) =>
              edit(`${id}:fanout`, () =>
                update(id, { fanout: fanout === base.fanout ? undefined : fanout }),
              )
            }
          />
        </Section>
      )}
      {running && !source && <OutageControls id={id} name={data.label} />}
      {more.length > 0 && (
        <Disclosure
          title="More settings"
          aside={changed.length ? `${changed.length} changed` : undefined}
          startOpen={changed.length > 0}>
          {fields(more)}
        </Disclosure>
      )}
    </>
  );
}
