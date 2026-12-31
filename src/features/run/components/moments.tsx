"use client";

import { useMemo, useState } from "react";
import { clock } from "@/lib/simulation/recording";
import { timelineOf } from "@/lib/simulation/timeline";
import { useRun } from "../run-provider";
import { useGoTo } from "../use-run-actions";
import { Place } from "./place";

const SHOWN = 6;
const dots = {
  hot: "bg-(--hot-fill)",
  warm: "bg-(--warm-fill)",
  ok: "bg-(--ok)",
  plain: "bg-(--field)",
};

export function useMoments() {
  const findings = useRun((s) => s.findings);
  const names = useRun((s) => s.names);
  const load = useRun((s) => s.tested.profile);
  const seconds = useRun((s) => s.run.frames.length);
  const { issues } = useRun((s) => s.readiness);
  const moments = useMemo(
    () => timelineOf(findings, load, seconds, (id) => names.get(id) ?? ""),
    [findings, load, seconds, names],
  );
  const loose = issues.filter((issue) => issue.nodeId && issue.severity === "warning");
  return { moments, loose };
}

// The run as a story, from cause to effect. It follows the player, and each
// step goes to its moment and its place.
export function Moments() {
  const { moments, loose } = useMoments();
  const names = useRun((s) => s.names);
  const seek = useRun((s) => s.seek);
  const goTo = useGoTo();
  const [all, setAll] = useState(false);
  const more = moments.filter(({ rank = 0 }) => rank >= SHOWN).length;
  const shown = all || more === 1 ? moments : moments.filter(({ rank = 0 }) => rank < SHOWN);
  const passed = useRun((s) => shown.findLastIndex(({ second }) => second <= s.second));
  return (
    <div className="px-2 pt-1 pb-3">
      {shown.length === 0 && (
        <p className="px-2 py-1 leading-5 text-pretty text-muted-foreground">
          Nothing broke or came close, and the traffic stayed the same.
        </p>
      )}
      <ol>
        {shown.map(({ second, title, text, tone, target }, i) => (
          <li
            key={`${second} ${title} ${text}`}
            aria-current={i === passed ? "step" : undefined}
            className="relative">
            {/* Filled as far as the player is. */}
            {i < shown.length - 1 && (
              <span aria-hidden className={`absolute top-4.5 -bottom-4.5 left-14.25 w-0.5 -translate-x-1/2 ${i < passed ? "bg-(--answered)" : "bg-(--track)"}`} />
            )}
            <button
              type="button"
              onClick={() => (target ? goTo(target, second) : seek(second))}
              className={`flex w-full gap-3 rounded-lg p-2 text-left leading-5 hover:bg-(--hover) focus-visible:-outline-offset-2! ${i === passed ? "bg-(--hover)" : ""}`}>
              <span className={`w-8 shrink-0 text-right ${i === passed ? "font-semibold" : "text-muted-foreground"}`}>
                {clock(second)}
              </span>
              <span aria-hidden className={`relative mt-1.25 size-2.5 shrink-0 rounded-full ${dots[tone]}`} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium wrap-anywhere">{title}</span>
                {text && <span className="block text-pretty text-muted-foreground">{text}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {more > 1 && (
        <button type="button" onClick={() => setAll(!all)} className="press mt-1 ml-13 px-2 font-medium text-primary">
          {all ? "Show fewer" : `Show ${more} more`}
        </button>
      )}
      {loose.length > 0 && (
        <section className={shown.length ? "mt-3" : ""}>
          <h3 className="px-2 font-medium">Not part of the run</h3>
          <ul className="mt-1">
            {loose.map((issue) => (
              <li key={issue.id}>
                <Place
                  id={issue.nodeId}
                  name={names.get(issue.nodeId!) ?? "Not connected"}
                  detail={issue.message}
                  onOpen={() => goTo({ kind: "node", id: issue.nodeId! })}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
