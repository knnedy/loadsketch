"use client";

import { Choice, Disclosure, Field, Figures, Section } from "@/components/controls";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useRun, useShare } from "@/features/run/run-provider";
import { protocolPresets } from "@/lib/catalog/protocols";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { EDGE_DEFAULTS } from "@/lib/simulation/presets";
import { MAX_LABEL_LENGTH } from "@/lib/topology/limits";
import type { AppEdge } from "@/lib/topology/types";
import { perSecond } from "@/lib/simulation/recording";

export function LinkSettings({ edge }: { edge: AppEdge }) {
  const { id, source, target } = edge;
  const data = edge.data!;
  const now = useRun((s) => s.run.frames[s.second - 1]?.edges[id]);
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
  const threshold = data.breakerThreshold ?? 0;
  const drop = (value: number, base: number) => (value === base ? undefined : value);
  const failed = now?.failed ?? 0;
  const breaker = { off: "None", closed: "Closed", open: "Open", "half-open": "Testing" }[
    now?.breaker ?? "off"
  ];

  return (
    <>
      {now && (
        <div className="p-4">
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
        </div>
      )}
      <Section>
        <Field
          label={splits ? "Weight" : "Used by"}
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
      <Section title="After sending">
        {queue ? (
          <p className="text-xs leading-4 text-muted-foreground">
            A queue sends only what the other side has room for, and keeps the rest until then. A
            job that fails goes back in the queue and is tried again until it works.
          </p>
        ) : (
          <Choice
            label="After sending"
            value={data.style}
            options={[
              { value: "sync", label: "Waits", hint: `If ${to} fails, ${from} fails too.` },
              { value: "async", label: "Moves on", hint: `If ${to} loses a request, nobody is told.` },
            ]}
            onChange={(style) => setStyle(id, style)}
          />
        )}
      </Section>
      {waits && (
        <Section title="When a call fails">
          <Field
            label="Tries again"
            hint={
              retries
                ? `Every retry is extra traffic for ${to}, which can keep it down.`
                : `A failed call fails the request.`
            }
            unit="×"
            min={0}
            max={5}
            off="Never"
            value={retries}
            changed={data.retries !== undefined}
            onChange={(next) =>
              edit(`${id}:retries`, () => setRetry(id, { retries: drop(Math.round(next), 0) }))
            }
            onReset={() => setRetry(id, { retries: undefined, backoffMs: undefined })}
          />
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
                : `Off. Turn it on to stop calling ${to} while it fails.`
            }
            unit="%"
            min={0}
            max={95}
            step={5}
            off="Off"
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
      <Disclosure
        title="Label and arrow"
        aside={data.label}
        startOpen={!!data.label}>
        <input
          aria-label="Label"
          placeholder="Label, like gRPC"
          value={data.label ?? ""}
          maxLength={MAX_LABEL_LENGTH}
          onChange={(event) => edit(`${id}:label`, () => setLabel(id, event.target.value))}
          className="h-9 w-full rounded-lg border bg-(--well) px-2.5"
        />
        <div className="flex flex-wrap gap-1.5">
          {protocolPresets.map((protocol) => (
            <button
              key={protocol}
              type="button"
              aria-pressed={data.label === protocol}
              onClick={() => setLabel(id, data.label === protocol ? "" : protocol)}
              className="press h-7 rounded-lg border px-2 text-xs text-muted-foreground hover:bg-(--hover) hover:text-foreground aria-pressed:border-primary aria-pressed:text-foreground">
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
            { value: "none", label: "None" },
          ]}
          onChange={(direction) => setDirection(id, direction)}
        />
        <p className="text-xs text-muted-foreground">
          These only change how the link looks.
        </p>
      </Disclosure>
    </>
  );
}
