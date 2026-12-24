"use client";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import type { LoadProfile } from "@/lib/simulation/load-profile";
import { Fader } from "../components/fader";
import { RunDock } from "../components/run-dock";
import { Stage } from "../components/stage";
import { concepts } from "../concepts";
import type { Concept } from "../concepts/view";
import { clock, nodeById, slotsOf, type Overrides } from "../scene";
import { usePlayback } from "../use-playback";

export const spikeOf = (factor: number): LoadProfile => ({
  kind: "spike",
  startS: 60,
  durationS: 120,
  factor,
});

export function ConceptScreen({ id }: { id: Concept["id"] }) {
  const concept = concepts[id];
  const [overrides, setOverrides] = useState<Overrides>({});
  const [factor, setFactor] = useState(3);
  const profile = useMemo(() => spikeOf(factor), [factor]);
  const playback = usePlayback(overrides, profile);
  const [focus, setFocus] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) =>
      event.key === "Escape" && setFocus(null);
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const { graph, frame, summary, playing } = playback;
  const broken = summary.nodes
    .filter((item) => item.firstRefusedAt !== null)
    .sort((a, b) => a.firstRefusedAt! - b.firstRefusedAt!)[0];
  const node = focus ? nodeById.get(focus)! : null;
  const config = graph.nodes.find((item) => item.id === focus);
  const now = focus ? frame.nodes[focus] : null;
  const slots = config ? slotsOf(config) : 0;

  return (
    <main
      data-concept={id}
      className="concept relative h-[calc(100dvh-2.75rem)] overflow-hidden text-sm sm:h-dvh">
      <Stage
        concept={concept}
        graph={graph}
        frame={frame}
        moving={playing}
        focus={focus}
        onSelect={(next) => setFocus(next === focus ? null : next)}
        inset={{ top: node ? 64 : 112, bottom: 108, left: 24, right: node ? 324 : 24 }}
      />
      <header
        className="pointer-events-none absolute inset-x-6 top-5 flex items-start justify-between gap-6 transition-opacity duration-150 data-hidden:opacity-0 motion-reduce:transition-none sm:top-6"
        data-hidden={node ? "" : undefined}>
        <div aria-live="polite">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {broken
              ? `${nodeById.get(broken.id)!.label} runs out of room at ${clock(broken.firstRefusedAt!)}`
              : "Everything keeps up"}
          </h1>
          <p className="mt-1 text-[13.5px] text-muted-foreground">
            {broken
              ? `${formatRateCompact(summary.dropped + summary.lost)} requests lost in this run`
              : "No requests lost in this run"}
          </p>
        </div>
        <dl className="hidden shrink-0 space-y-0.5 text-[13px] lg:block">
          {concept.legend.map(([sign, meaning]) => (
            <div key={sign} className="flex justify-end gap-2">
              <dt className="font-semibold">{sign}</dt>
              <dd className="text-muted-foreground">{meaning}</dd>
            </div>
          ))}
        </dl>
      </header>

      {node && config && now && (
        <aside
          key={node.id}
          aria-label={node.label}
          className="floating enter absolute top-6 right-4 w-72 rounded-2xl p-4 max-sm:hidden">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">{node.label}</h2>
            <button
              type="button"
              aria-label="Back to the whole system"
              onClick={() => setFocus(null)}
              className="press grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
          <dl className="mt-3 space-y-1.5 text-[13px]">
            {[
              [node.preset === "client" ? "Sending" : "Arriving", `${formatRateCompact(now.offered)}/s`],
              ...(slots ? [["Busy", `${Math.round(now.utilization * 100)}%`]] : []),
              ...(config.buffer
                ? [["Waiting", `${formatRateCompact(now.queue)} of ${formatRateCompact(config.buffer)}`]]
                : []),
              ...(now.dropped >= 0.5
                ? [["Lost", `${formatRateCompact(now.dropped)}/s`]]
                : []),
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {slots > 0 && (
            <div className="mt-4 border-t border-border pt-3.5">
              <div className="flex justify-between text-[13px]">
                <span className="text-muted-foreground">Capacity</span>
                <span className="font-medium">
                  {config.capacity.toLocaleString("en")}/s
                </span>
              </div>
              <Fader
                label="Capacity"
                valueText={`${config.capacity} requests a second`}
                value={config.capacity}
                min={50}
                max={Math.max(1000, (node.config.capacity ?? 5000) * 3)}
                step={50}
                onChange={(capacity) =>
                  setOverrides((all) => ({
                    ...all,
                    [node.id]: { ...all[node.id], capacity },
                  }))
                }
                className="w-full"
              />
              <p className="mt-2 text-xs leading-4.5 text-muted-foreground">
                Works on {slots.toLocaleString("en")}{" "}
                {slots === 1 ? "request" : "requests"} at once,{" "}
                {config.latencyMs} ms each.
              </p>
            </div>
          )}
        </aside>
      )}

      <div className="absolute bottom-4 left-1/2 w-[min(860px,calc(100%-1.5rem))] -translate-x-1/2">
        <RunDock playback={playback} factor={factor} onFactor={setFactor} />
      </div>
    </main>
  );
}
