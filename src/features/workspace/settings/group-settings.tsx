"use client";

import { StickyNote } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Section } from "@/components/controls";
import { Tile } from "@/components/tile";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useNow, useRun } from "@/features/run/run-provider";
import { useGroupNow } from "@/features/run/use-group-now";
import { limitOf, perSecond, readingOf } from "@/lib/simulation/recording";
import { setupOf } from "@/lib/simulation/setup";
import { isPart, lookOf, nameOf } from "@/lib/topology/kinds";
import type { AppNode } from "@/lib/topology/types";
import { Big } from "./lead";

const words = { hot: "Losing requests", warm: "Close to its limit" };

// How busy the group is, and which component in it to look at.
function Lead({ id }: { id: string }) {
  const now = useGroupNow(id);
  const names = useRun((s) => s.names);
  const { select } = useDiagram();
  const { config, now: state } = useNow(now?.busiest ?? "");
  if (!now) return null;
  const { inflow, sent, worst, busiest } = now;
  const entering = inflow >= 0.5 || sent < 0.5;
  const reading = config && readingOf(config, state);
  const does = !reading
    ? null
    : state?.down
      ? "is down."
      : worst === "hot"
        ? `is ${reading.value[0].toLowerCase()}${reading.value.slice(1)}.`
        : state && state.queue >= 1
          ? `has ${reading.value}.`
          : Number.isFinite(limitOf(config))
            ? `is the busiest, at ${reading.value}.`
            : null;
  return (
    <div className="px-4 pt-1 pb-4">
      <div className="flex items-start justify-between gap-3">
        <Big value={perSecond(entering ? inflow : sent)} rest={entering ? "comes in" : "sent from here"} />
        {worst && (
          <span
            data-health={worst}
            className="mt-1 shrink-0 rounded-md border border-(--health) px-1.5 py-0.5 text-xs font-medium text-(--health-text)">
            {words[worst]}
          </span>
        )}
      </div>
      {busiest && does && (
        <p className="mt-1.5 leading-4.5 text-pretty text-muted-foreground">
          <button type="button" onClick={() => select([busiest])} className="font-medium text-foreground hover:underline">
            {names.get(busiest)}
          </button>{" "}
          {does}
        </p>
      )}
    </div>
  );
}

// While designing it says what it is set up to take, and in a run how busy it is.
function Row({ node }: { node: AppNode }) {
  const { select, takeOut } = useDiagram();
  const running = useTopologyStore((s) => s.running);
  const part = useRun((s) => s.parts.get(node.id));
  const { config, now } = useNow(node.id);
  const look = isPart(node) ? lookOf(node.data) : null;
  const reading = running && config && now ? readingOf(config, now) : null;
  const alert = reading?.health === "hot" || reading?.health === "warm";
  const limited = !!config && config.role !== "source" && Number.isFinite(limitOf(config));
  return (
    <li className="group/row flex items-center rounded-lg pr-1 hover:bg-(--hover)">
      <button type="button" onClick={() => select([node.id])} className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left">
        {look ? (
          <Tile icon={look.icon} kind={look.kind} size={28} />
        ) : (
          <span className="grid size-7 shrink-0 place-items-center text-muted-foreground">
            <StickyNote className="size-4" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3 leading-4.5">
            <span className="truncate font-medium">{nameOf(node)}</span>
            {reading && (
              <span data-health={reading.health} className={`shrink-0 ${alert ? "font-medium text-(--health-text)" : ""}`}>
                {reading.value}
              </span>
            )}
          </span>
          {reading && limited ? (
            <span aria-hidden data-health={reading.health} className="mt-1.5 block h-1 overflow-hidden rounded-full bg-(--track)">
              <span
                className={`block h-full origin-left rounded-full ${alert ? "bg-(--health)" : "bg-(--answered)"}`}
                style={{ transform: `scaleX(${now?.down ? 0 : Math.min(1, now?.utilization ?? 0)})` }}
              />
            </span>
          ) : (
            !reading && part && (
              <span className="block truncate text-xs leading-4 text-muted-foreground">{setupOf(part)}</span>
            )
          )}
        </span>
      </button>
      {!running && (
        <button
          type="button"
          onClick={() => takeOut(node.id)}
          title="Move it out of the group"
          className="press h-7 shrink-0 rounded-md px-2 text-xs text-muted-foreground opacity-0 group-hover/row:opacity-100 hover:text-foreground focus-visible:opacity-100 pointer-coarse:opacity-100">
          Take out
        </button>
      )}
    </li>
  );
}

// Its name is above, and its colour on the bar over it while designing.
export function GroupSettings({ group }: { group: AppNode }) {
  const inside = useTopologyStore(
    useShallow((s) => s.nodes.filter((node) => node.parentId === group.id)),
  );
  // As they stand on the canvas, so a row never moves while a run plays.
  const rows = inside.toSorted((a, b) => a.position.x - b.position.x || a.position.y - b.position.y);
  return (
    <>
      {inside.length > 0 && <Lead id={group.id} />}
      <Section title="Inside">
        {inside.length ? (
          <ul className="-mx-2">
            {rows.map((node) => (
              <Row key={node.id} node={node} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Drag components onto it to add them.</p>
        )}
      </Section>
    </>
  );
}
