"use client";

import { Tile } from "@/components/tile";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { Limit } from "@/lib/simulation/limits";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { sendersIn } from "@/lib/simulation/graph";
import { perSecond } from "@/lib/simulation/recording";
import { isPart, lookOf } from "@/lib/topology/kinds";
import { useClimb, useRun } from "../run-provider";
import { useGoTo } from "../use-run-actions";
import { timesNow } from "./answer";

const SHOWN = 4;

function Row({ limit, place }: { limit: Limit; place: number }) {
  const goTo = useGoTo();
  const node = useTopologyStore((s) => s.nodes.find(({ id }) => id === limit.id));
  if (!node || !isPart(node)) return null;
  const { icon, kind } = lookOf(node.data);
  // Why a small component can stand a lot of traffic: most never gets to it.
  const { share } = limit;
  const notes = [
    limit.kind === "rate" && "Its rate limit",
    limit.kind === "places" && `Takes ${formatRateCompact(limit.demand * limit.factor)} at once`,
    share < 0.995 && `${Number((share * 100).toPrecision(2))}% of requests reach it`,
  ].filter(Boolean);
  return (
    <li>
      <button
        type="button"
        onClick={() => goTo({ kind: "node", id: limit.id })}
        className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left hover:bg-(--hover)">
        <span className="w-3 shrink-0 text-muted-foreground">{place}</span>
        <Tile icon={icon} kind={kind} size={28} />
        <span className="min-w-0 flex-1 leading-4.5">
          <span className="block truncate font-medium">{node.data.label}</span>
          {notes.length > 0 && (
            <span className="block text-sm text-muted-foreground">{notes.join(" · ")}</span>
          )}
        </span>
        <span className="shrink-0 text-right leading-4.5">
          <span className="block font-semibold">{perSecond(limit.rate)}</span>
          <span className="block text-sm text-muted-foreground">{timesNow(limit.factor)} now</span>
        </span>
      </button>
    </li>
  );
}

// What stops the traffic from growing, in the order it would.
export function Limits() {
  const { climb, rising } = useClimb();
  const grows = useRun((s) => [...s.parts.values()].some((node) => node.maxInstances > 0));
  const sources = useRun((s) => sendersIn(s.graph).length);
  // Until the new ones are there, these are about the design before a change.
  const old = useRun((s) => s.pending);
  if (!climb?.limits.length || rising) return null;
  return (
    <div aria-busy={old} className={`border-t px-4 pt-3 pb-4 transition-opacity ${old ? "opacity-50" : ""}`}>
      <h3 className="font-medium">What runs out first</h3>
      <p className="mt-0.5 text-sm leading-4.5 text-muted-foreground">
        Make room at one, and the next becomes the limit.
      </p>
      <ol className="-mx-2 mt-1.5">
        {climb.limits.slice(0, SHOWN).map((limit, i) => (
          <Row key={`${limit.id} ${limit.kind}`} limit={limit} place={i + 1} />
        ))}
      </ol>
      <p className="mt-2 text-sm leading-4.5 text-pretty text-muted-foreground">
        This is traffic it can take for as long as it lasts, so a line that keeps growing is too
        much.{sources > 1 && ` It counts ${sources === 2 ? "both" : `all ${sources}`} sources of traffic together.`}
        {grows && " Components that add copies count with the most they may have."}
      </p>
    </div>
  );
}
