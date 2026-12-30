"use client";

import type { ReactNode } from "react";
import { CopyMinus, Power, PowerOff } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { NodeConfigPatch } from "@/features/diagram/store/types";
import { useNow, useRun } from "@/features/run/run-provider";
import { sharesReads } from "@/lib/simulation/copies";
import type { PresetKey } from "@/lib/simulation/presets";
import { baseOf, profileFor } from "@/lib/simulation/profiles";
import type { SimNode } from "@/lib/simulation/types";
import type { TopologyNodeData } from "@/lib/topology/types";
import { lookOf } from "@/lib/topology/kinds";
import { clock } from "@/lib/simulation/recording";
import { SECONDS } from "@/lib/simulation/run-settings";
import {
  Disclosure,
  Field,
  Options,
  secondary,
  Section,
  Toggle,
  type FieldSpec,
} from "@/components/controls";
import { Connections } from "./connections";
import { Lead } from "./lead";

export type Key =
  | "rps"
  | "capacity"
  | "instances"
  | "hitRatio"
  | "buffer"
  | "timeoutMs"
  | "atOnce"
  | "rateLimit"
  | "rateBurst"
  | "latencyMs"
  | "failRate"
  | "maxInstances"
  | "targetBusy"
  | "startupS"
  | "quietS"
  | "noticeS"
  | "returnS"
  | "items"
  | "reading"
  | "partitions";

const MANY = 1_000_000_000;

export const specs: Record<Key, FieldSpec & { factor?: number }> = {
  rps: { label: "Requests sent", hint: "Before any change in traffic.", unit: "/s", scale: "double", min: 0, max: 160000, limit: MANY },
  capacity: { label: "Each copy handles", hint: "Requests it finishes per second.", unit: "/s", scale: "double", min: 1, max: 160000, limit: MANY },
  instances: { label: "Copies", hint: "They share the work.", min: 1, max: 20, limit: 10000, counts: true },
  hitRatio: { label: "Answers itself", hint: "The rest goes on to what's behind it.", unit: "%", min: 0, max: 100, factor: 100 },
  buffer: { label: "Can keep waiting", hint: "Past this, requests are refused.", scale: "double", min: 0, max: 160000, limit: MANY, off: "None", start: 1000 },
  atOnce: { label: "Holds at once", hint: "Requests each copy can have open, also while it waits for others.", scale: "double", min: 0, max: 10000, limit: 1_000_000, off: "No limit", start: 100 },
  timeoutMs: { label: "Waits in line at most", hint: "Requests that are not started by then fail.", unit: "ms", scale: "double", min: 0, max: 60000, off: "No limit", start: 1000 },
  rateLimit: { label: "Rate limit", hint: "Refuses anything above this, before it takes up room.", unit: "/s", scale: "double", min: 0, max: 160000, limit: MANY, off: "Off", start: 1000 },
  rateBurst: { label: "Burst", hint: "Requests let through at once after a quiet moment.", scale: "double", min: 0, max: 160000, limit: MANY, off: "Auto" },
  maxInstances: { label: "At most", hint: "It never adds more.", min: 1, max: 50, limit: 10000, counts: true },
  startupS: { label: "New copy ready after", hint: "Until then it doesn't help.", unit: "s", min: 0, max: 120, step: 5, limit: 600 },
  targetBusy: { label: "Keeps copies busy", hint: "Adds copies above this, and removes them below it.", unit: "%", min: 10, max: 100, step: 5, factor: 100 },
  quietS: { label: "Removes extras after", hint: "How long it has to be quiet first.", unit: "s", min: 0, max: 300, step: 15, limit: 3600 },
  noticeS: { label: "Notices after", hint: "Until then its requests fail.", unit: "s", min: 0, max: 120, step: 0.5, limit: 600 },
  returnS: { label: "Uses it again after", hint: "Once it's back.", unit: "s", min: 0, max: 180, step: 0.5, limit: 600 },
  items: { label: "Items to fetch again", hint: "It comes back empty, and each is fetched once before it can answer.", scale: "double", min: 0, max: 1_000_000, limit: MANY, off: "None", start: 10_000 },
  reading: { label: "Only reading", hint: "The rest writes, and every copy of a database has to do that. 95% is our estimate.", unit: "%", min: 0, max: 100, factor: 100 },
  partitions: { label: "Partitions", hint: "Each one is read by one copy of a worker, so more copies than this do nothing.", min: 1, max: 50, limit: 10000, counts: true },
  latencyMs: { label: "Time per request", hint: "When it isn't busy.", unit: "ms", min: 0, max: 500, limit: 600000 },
  failRate: { label: "Fails anyway", hint: "Requests that fail however busy it is.", unit: "%", min: 0, max: 100, step: 0.5, factor: 100 },
};

const LEAST = { label: "At least", hint: "These always run." };

const main: Record<PresetKey, Key[]> = {
  client: ["rps"],
  cache: ["capacity", "hitRatio"],
  loadBalancer: ["capacity"],
  gateway: ["capacity", "rateLimit"],
  compute: ["capacity", "latencyMs"],
  database: ["capacity", "buffer"],
  queue: ["capacity", "buffer"],
  external: ["latencyMs", "failRate"],
};
const every: Key[] = ["atOnce", "buffer", "timeoutMs", "rateLimit", "rateBurst", "latencyMs", "failRate"];

// What it runs at once is its limit, so it has no speed of its own to set.
export const onlyPlaces = (base: SimNode) => base.power === Infinity && base.atOnce > 0;

// A published rate limit is the first thing to know about a service.
function mainOf(preset: PresetKey, base: SimNode): Key[] {
  if (base.partitions > 0) return ["partitions", ...main[preset]];
  if (onlyPlaces(base)) return ["atOnce", "latencyMs"];
  return base.rateLimit > 0 && !main[preset].includes("rateLimit")
    ? [...main[preset], "rateLimit"]
    : main[preset];
}

function moreOf(preset: PresetKey, data: TopologyNodeData, base: SimNode) {
  if (preset === "client") return [];
  const placed = onlyPlaces(base);
  const growing: Key[] = data.maxInstances ? ["targetBusy", "quietS"] : [];
  return [...growing, ...every].filter((key) => {
    if (mainOf(preset, base).includes(key)) return false;
    if (key === "atOnce" && placed) return false;
    if (key === "rateBurst") return !!(data.rateLimit ?? base.rateLimit);
    if (preset === "external") return key === "rateLimit";
    if (preset === "queue") return key !== "latencyMs" && key !== "atOnce";
    // Nothing waits without a waiting line, so nothing can give up.
    if (key === "timeoutMs") return !!(data.buffer ?? base.buffer);
    return true;
  });
}

function specOf(key: Key, preset: PresetKey, base: SimNode, single?: boolean) {
  const spec = specs[key];
  if (key === "atOnce" && onlyPlaces(base)) {
    const each = single ? "" : "In each copy. ";
    const rest = base.buffer > 0 ? "The rest wait." : "The rest are refused.";
    return { ...spec, label: "Runs at once", hint: `${each}${rest}`, min: 1, off: undefined, start: undefined };
  }
  if (preset !== "queue") return spec;
  if (key === "capacity") return { ...spec, label: "Each copy passes on", hint: "Messages per second, if there is room for them." };
  if (key === "timeoutMs") return { ...spec, label: "Drops after", hint: "Older messages are thrown away without telling anyone." };
  return spec;
}

const KUBERNETES =
  "https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/";
const FIRST_MOST = 10;

// Copies that follow the traffic, for the components that can do that.
function Autoscaling({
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
    <Section>
      <Toggle
        label="Add copies when busy"
        hint="And remove them when it's quiet."
        on={automatic}
        onChange={(next) =>
          onChange(
            next
              ? { maxInstances: Math.max(FIRST_MOST, least) }
              : { maxInstances: undefined, targetBusy: undefined, startupS: undefined, quietS: undefined },
          )
        }
      />
      {automatic && (
        <>
          {fields(["instances", "maxInstances", "startupS"])}
          <p className="text-xs leading-4.5 text-pretty text-muted-foreground">
            It checks every 15 seconds and at most doubles, or adds 4 if that is more, like Kubernetes.
            The times and how busy it keeps them are our estimates.{" "}
            <a href={KUBERNETES} target="_blank" rel="noreferrer" className="whitespace-nowrap text-primary hover:underline">
              How Kubernetes does it<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        </>
      )}
    </Section>
  );
}

// What a load balancer does about a server that is down.
function Checks({
  data,
  fields,
  choice,
  on,
  onChange,
}: {
  data: TopologyNodeData;
  // With one server there is nobody else to send to, except its own copies.
  choice: boolean;
  fields: (keys: Key[]) => ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  const { checks } = profileFor(data.componentId, data.category);
  return (
    <Section>
      {choice && (
        <Toggle
          label="Stop using servers that are down"
          hint="The others get their requests. Turn it off if each one does a different job."
          on={on}
          onChange={onChange}
        />
      )}
      {on && (
        <>
          {fields(["noticeS", "returnS"])}
          {checks && (
            <p className="text-xs leading-4.5 text-pretty text-muted-foreground">
              {checks.says} We use the average.{" "}
              <a href={checks.url} target="_blank" rel="noreferrer" className="whitespace-nowrap text-primary hover:underline">
                Read it<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          )}
        </>
      )}
    </Section>
  );
}

// What happens to the requests of a cache that is down, and once it is back.
function Refilling({
  id,
  fields,
  on,
  onChange,
}: {
  id: string;
  fields: (keys: Key[]) => ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  const behind = useTopologyStore(
    useShallow((s) =>
      s.edges.filter((edge) => edge.source === id && edge.data?.style !== "async").map((edge) => edge.target),
    ),
  );
  const names = useRun((s) => s.names);
  if (behind.length === 0) {
    return (
      <Section>
        <p className="text-xs leading-4.5 text-pretty text-muted-foreground">
          Nothing is behind it, so its requests fail while it is down. Link it to a database to
          let them go there.
        </p>
      </Section>
    );
  }
  const who = behind.length === 1 ? names.get(behind[0]) : "What's behind it";
  return (
    <Section>
      <Toggle
        label="Go on without it when it's down"
        hint={on ? `${who} gets all of its requests.` : "Its requests fail."}
        on={on}
        onChange={onChange}
      />
      {fields(["items"])}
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
  const { config, now } = useNow(id);
  const outage = useRun((s) => s.outages.find((item) => item.id === id));
  const takeDown = useRun((s) => s.takeDown);
  const bringBack = useRun((s) => s.bringBack);
  const changeOutage = useRun((s) => s.changeOutage);
  const copies = config ? Math.max(config.instances, (now?.copies ?? 0) + (now?.lost ?? 0)) : 1;
  const one = config?.oneWriter ? "read copy" : "copy";
  if (!outage) {
    return (
      <Section title="What if it fails?">
        {copies > 1 && (
          <button type="button" onClick={() => takeDown(id, 1)} className={`${secondary} w-full`}>
            <CopyMinus />
            Take one {one} down for a minute
          </button>
        )}
        <button type="button" onClick={() => takeDown(id)} className={`${secondary} w-full`}>
          <PowerOff />
          {copies > 1 ? `Take all ${copies.toLocaleString("en")} copies down` : `Take ${name} down for a minute`}
        </button>
      </Section>
    );
  }
  const { from, until, copies: gone } = outage;
  const length = until - from;
  return (
    <Section title={gone ? "Some copies down" : "Taken down"} aside={`${clock(from)} to ${clock(until)}`}>
      {gone && copies > 2 && (
        <Field
          label="Copies down"
          hint={config?.oneWriter ? "The one that does the writing stays up." : `Of the ${copies.toLocaleString("en")} there are.`}
          min={1}
          max={copies - 1}
          counts
          value={gone}
          onChange={(next) => changeOutage({ ...outage, copies: next })}
        />
      )}
      <Field
        label="Goes down at"
        hint={`${clock(from)} into the run.`}
        unit="s"
        min={0}
        max={SECONDS - 5}
        step={5}
        value={from}
        onChange={(next) =>
          changeOutage({ ...outage, from: next, until: Math.min(SECONDS, next + length) })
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
        onChange={(next) => changeOutage({ ...outage, until: from + next })}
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
  const running = useTopologyStore((s) => s.running);
  const { edit } = useDiagram();
  const { preset, kind } = lookOf(data);
  const base = baseOf(data.componentId, data.category, data);
  const { single, alone } = profileFor(data.componentId, data.category);
  const fixed = single || alone;
  const shares = useRun((s) => s.graph.nodes.some(sharesReads));
  const source = preset === "client";
  const choosesLinks = source || preset === "loadBalancer" || preset === "compute" || preset === "gateway";
  const more = moreOf(preset, data, base);
  const servers = useTopologyStore((s) => s.edges.filter((edge) => edge.source === id).length);
  // One server with copies is checked in the same way, copy by copy.
  const copied = useRun((s) => {
    const behind = s.graph.edges.filter((edge) => edge.source === id).map(({ target }) => target);
    return s.graph.nodes.some((node) => behind.includes(node.id) && node.instances > 1);
  });
  const checking =
    preset === "loadBalancer" && (servers > 1 || copied) && (data.fanout ?? base.fanout) === "split";
  const changed = more.filter((key) => data[key] !== undefined);

  const set = (key: Key, patch: NodeConfigPatch) =>
    edit(`${id}:${key}`, () => update(id, patch));
  const fields = (keys: Key[]) =>
    keys.map((key) => {
      const { factor = 1, ...spec } = {
        ...specOf(key, preset, base, fixed),
        ...(key === "instances" && LEAST),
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
              // An older design may still have a speed here, which this replaces.
              ...(onlyPlaces(base) && data.capacity !== undefined && {
                atOnce: data.atOnce ?? base.atOnce,
                capacity: undefined,
                [key]: raw,
              }),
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

  return (
    <>
      <Lead
        id={id}
        kind={kind}
        single={alone || (single && !data.maxInstances && !data.instances)}
        alone={alone}
        copies={
          data.maxInstances || alone || (single && !data.instances)
            ? undefined
            : {
                value: data.instances ?? base.instances,
                changed: data.instances !== undefined,
                onChange: (next) =>
                  set("instances", { instances: next === base.instances ? undefined : next }),
                onReset: () => set("instances", { instances: undefined }),
              }
        }
      />
      <Section>{fields([...mainOf(preset, base), ...(source && shares ? (["reading"] as const) : [])])}</Section>
      {preset === "compute" && (!single || !!data.maxInstances) && (
        <Autoscaling
          fields={fields}
          least={data.instances ?? base.instances}
          automatic={!!data.maxInstances}
          onChange={(patch) => set("maxInstances", patch)}
        />
      )}
      {preset === "cache" && (data.hitRatio ?? base.hitRatio) > 0 && (
        <Refilling
          id={id}
          fields={fields}
          on={data.passesOn ?? base.passesOn}
          onChange={(on) =>
            edit(`${id}:passesOn`, () => update(id, { passesOn: on === base.passesOn ? undefined : on }))
          }
        />
      )}
      {checking && (
        <Checks
          data={data}
          fields={fields}
          choice={servers > 1}
          on={data.takesOver ?? base.takesOver}
          onChange={(on) =>
            edit(`${id}:takesOver`, () =>
              update(id, on ? { takesOver: undefined } : { takesOver: false, noticeS: undefined, returnS: undefined }),
            )
          }
        />
      )}
      {more.length > 0 && (
        <Disclosure
          title="More settings"
          aside={changed.length ? `${changed.length} changed` : undefined}
          startOpen={changed.length > 0}>
          {fields(more)}
        </Disclosure>
      )}
      <Connections id={id} what={preset === "queue" ? "messages" : "requests"} source={source}>
        {choosesLinks && (
          <Options
            label="Where each request goes"
            value={data.fanout ?? base.fanout}
            options={[
              { value: "all", label: "Each request goes to all of them", hint: "Like a server that calls a cache and a payment service." },
              { value: "split", label: "Each request goes to one of them", hint: "Like a load balancer. The weight on each link sets its part." },
            ]}
            onChange={(fanout) =>
              edit(`${id}:fanout`, () =>
                update(id, { fanout: fanout === base.fanout ? undefined : fanout }),
              )
            }
          />
        )}
      </Connections>
      {running && !source && <OutageControls id={id} name={data.label} />}
      {!source && <Origin data={data} />}
    </>
  );
}
