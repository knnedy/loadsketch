"use client";

import { Choice, Field, Figures, Options, Section } from "@/components/controls";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useRun, useShare } from "@/features/run/run-provider";
import { protocolPresets } from "@/lib/catalog/protocols";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { EDGE_DEFAULTS } from "@/lib/simulation/presets";
import type { AppEdge } from "@/lib/topology/types";
import { perSecond } from "@/lib/simulation/recording";
import { LinkStrip } from "./link-strip";

export function LinkSettings({ edge }: { edge: AppEdge }) {
  const { id, source, target } = edge;
  const data = edge.data!;
  const now = useRun((s) => s.run.frames[s.second - 1]?.edges[id]);
  const targetDown = useRun((s) => s.run.frames[s.second - 1]?.nodes[target]?.down);
  const names = useRun((s) => s.names);
  const queue = useRun((s) => s.parts.get(source)?.role === "queue");
  const { edit } = useDiagram();
  const setShare = useTopologyStore((s) => s.updateEdgeShare);
  const setRetry = useTopologyStore((s) => s.updateEdgeRetry);
  const setBreaker = useTopologyStore((s) => s.updateEdgeBreaker);
  const setStyle = useTopologyStore((s) => s.updateEdgeStyle);
  const setLabel = useTopologyStore((s) => s.updateEdgeLabel);
  const setDirection = useTopologyStore((s) => s.updateEdgeDirection);
  const { share, splits } = useShare(id);

  const from = names.get(source);
  const to = names.get(target);
  const waits = data.style !== "async" && !queue;
  const retries = data.retries ?? 0;
  const limit = data.retryLimit ?? 0;
  const threshold = data.breakerThreshold ?? 0;
  const drop = (value: number, base: number) => (value === base ? undefined : value);
  const count = (value: number) => Number(value.toFixed(1)).toLocaleString("en");
  const failed = now?.failed ?? 0;
  const breaker = { off: "None", closed: "Closed", open: "Open", "half-open": "Testing" }[
    now?.breaker ?? "off"
  ];

  const rename = (label: string) => edit(`${id}:label`, () => setLabel(id, label));

  return (
    <>
      <LinkStrip
        source={source}
        target={target}
        data={data}
        waits={waits}
        hot={failed >= 0.5 && !queue}
        onLabel={rename}
      />
      {now && (
        <div className="px-4 pt-1 pb-5">
          <Figures
            items={[
              { name: "Carrying", value: perSecond(now.flow) },
              {
                name: queue ? "Going back" : "Failing",
                value: perSecond(failed),
                tone: failed >= 0.5 && !queue ? "hot" : undefined,
              },
              ...(retries ? [{ name: "From retries", value: perSecond(now.retry) }] : []),
              ...(threshold
                ? [
                    {
                      name: "Breaker",
                      value: breaker,
                      tone: now.breaker === "open" ? ("hot" as const) : undefined,
                    },
                  ]
                : []),
            ]}
          />
          {now.part === 0 && (
            <p className="mt-3 text-xs leading-4.5 text-pretty text-muted-foreground">
              {targetDown
                ? `${from} noticed that ${to} is down and sends its requests to the others.`
                : `${to} is back. ${from} uses it again once enough checks went well.`}
            </p>
          )}
        </div>
      )}
      <Section title="On the diagram">
        <div className="flex flex-wrap gap-1.5">
          {protocolPresets.map((protocol) => (
            <button
              key={protocol}
              type="button"
              aria-pressed={data.label === protocol}
              onClick={() => rename(data.label === protocol ? "" : protocol)}
              className="press h-7.5 rounded-lg border px-2.5 text-xs font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground aria-pressed:border-primary aria-pressed:bg-primary/6 aria-pressed:text-foreground">
              {protocol}
            </button>
          ))}
        </div>
        <Choice
          label="Arrow"
          value={data.direction}
          options={[
            { value: "forward", label: "One way" },
            { value: "bidirectional", label: "Both ways" },
            { value: "none", label: "No arrow" },
          ]}
          onChange={(direction) => setDirection(id, direction)}
        />
        <p className="text-xs leading-4.5 text-muted-foreground">
          The label and the arrow only change how the link looks.
        </p>
      </Section>
      <Section>
        <Field
          label={splits ? "Weight" : "Goes through"}
          hint={
            splits
              ? `Gets about ${Math.round(share * 100)}% of what ${from} sends.`
              : `How many of ${from}'s requests go on to ${to}.`
          }
          unit="%"
          min={0}
          max={100}
          value={Math.round((data.share ?? 1) * 1000) / 10}
          changed={data.share !== undefined}
          onChange={(next) => edit(`${id}:share`, () => setShare(id, drop(next / 100, 1)))}
          onReset={() => setShare(id, undefined)}
        />
      </Section>
      <Section title={queue ? "How the queue sends" : `After calling ${to}`}>
        {queue ? (
          <p className="text-xs leading-4.5 text-pretty text-muted-foreground">
            A queue sends only what the other side has room for, and keeps the rest until then. A
            job that fails goes back in the queue and is tried again until it works.
          </p>
        ) : (
          <Options
            label={`After calling ${to}`}
            value={data.style}
            options={[
              { value: "sync", label: "Waits for the answer", hint: `If ${to} fails, the request fails too.` },
              { value: "async", label: "Carries on without it", hint: `Faster, but if ${to} loses it, nobody is told.` },
            ]}
            onChange={(style) => setStyle(id, style)}
          />
        )}
      </Section>
      {waits && (
        <Section title="When a call is slow or fails">
          <Field
            label="Gives up after"
            hint={`Then the call has failed, but ${to} still does the work.`}
            unit="s"
            min={0}
            max={60}
            step={0.5}
            limit={600}
            off="Never"
            start={30}
            value={(data.timeoutMs ?? EDGE_DEFAULTS.timeoutMs) / 1000}
            changed={data.timeoutMs !== undefined}
            onChange={(next) =>
              edit(`${id}:patience`, () =>
                setRetry(id, { timeoutMs: drop(next * 1000, EDGE_DEFAULTS.timeoutMs) }),
              )
            }
            onReset={() => setRetry(id, { timeoutMs: undefined })}
          />
          <Field
            label="Tries again"
            hint={
              retries
                ? `One request can become ${retries + 1} calls${limit ? "." : `, which can keep ${to} down.`}`
                : "A failed call fails the request."
            }
            min={0}
            max={5}
            counts
            off="Never"
            value={retries}
            changed={data.retries !== undefined}
            onChange={(next) =>
              edit(`${id}:retries`, () => setRetry(id, { retries: drop(Math.round(next), 0) }))
            }
            onReset={() => setRetry(id, { retries: undefined, retryLimit: undefined, backoffMs: undefined })}
          />
          {retries > 0 && (
            <Field
              label="Extra calls at most"
              hint={
                limit
                  ? `${count(limit * 100)} retries for every 100 new calls, counted over about 10 seconds.`
                  : "When a lot fails, a limit keeps retries from piling up."
              }
              unit="%"
              min={0}
              max={100}
              step={5}
              off="No limit"
              start={10}
              value={Math.round(limit * 1000) / 10}
              changed={data.retryLimit !== undefined}
              onChange={(next) =>
                edit(`${id}:retry-limit`, () => setRetry(id, { retryLimit: drop(next / 100, 0) }))
              }
              onReset={() => setRetry(id, { retryLimit: undefined })}
            />
          )}
          {retries > 0 && (
            <Field
              label="Waits before retrying"
              hint="Doubles after each try."
              unit="ms"
              min={0}
              max={5000}
              step={100}
              value={data.backoffMs ?? EDGE_DEFAULTS.backoffMs}
              changed={data.backoffMs !== undefined}
              onChange={(next) =>
                edit(`${id}:backoff`, () =>
                  setRetry(id, { backoffMs: drop(next, EDGE_DEFAULTS.backoffMs) }),
                )
              }
              onReset={() => setRetry(id, { backoffMs: undefined })}
            />
          )}
          <Field
            label="Circuit breaker"
            hint={
              threshold
                ? `Stops calling ${to} once this many calls fail.`
                : `Stops calling ${to} while it keeps failing.`
            }
            unit="%"
            min={0}
            max={95}
            step={5}
            off="Off"
            start={50}
            value={Math.round(threshold * 1000) / 10}
            changed={data.breakerThreshold !== undefined}
            onChange={(next) =>
              edit(`${id}:breaker`, () =>
                setBreaker(id, { breakerThreshold: drop(next / 100, 0) }),
              )
            }
            onReset={() =>
              setBreaker(id, { breakerThreshold: undefined, breakerCooldownMs: undefined })
            }
          />
          {threshold > 0 && (
            <Field
              label="Tests again after"
              hint="Then a tenth of calls go through for a second. If they work, it closes."
              unit="s"
              min={0.5}
              max={60}
              step={0.5}
              value={(data.breakerCooldownMs ?? EDGE_DEFAULTS.breakerCooldownMs) / 1000}
              changed={data.breakerCooldownMs !== undefined}
              onChange={(next) =>
                edit(`${id}:cooldown`, () =>
                  setBreaker(id, {
                    breakerCooldownMs: drop(next * 1000, EDGE_DEFAULTS.breakerCooldownMs),
                  }),
                )
              }
              onReset={() => setBreaker(id, { breakerCooldownMs: undefined })}
            />
          )}
          {now && now.blocked >= 0.5 && (
            <p className="text-xs text-muted-foreground">
              The breaker is stopping {formatRateCompact(now.blocked)} calls a second.
            </p>
          )}
        </Section>
      )}
    </>
  );
}
