"use client";

import { clock } from "@/lib/simulation/recording";
import { useRun } from "../run-provider";

const dots = { hot: "bg-(--hot-fill)", ok: "bg-(--ok)", plain: "bg-(--line)" };

// How a component added copies, step by step. It follows the player, and a
// step takes the player to its moment.
export function Story() {
  const growth = useRun((s) => s.findings.growth);
  const name = useRun((s) => growth && s.names.get(growth.id));
  const seek = useRun((s) => s.seek);
  const current = useRun(
    (s) => growth?.steps.findLastIndex((step) => step.second <= s.second) ?? -1,
  );
  if (!growth) return null;
  return (
    <div className="border-t px-4 pt-3 pb-2">
      <h3 className="font-medium">How {name} added copies</h3>
      <ol className="-mx-2 mt-1">
        {growth.steps.map(({ second, text, tone }, i) => (
          <li key={second} aria-current={i === current ? "step" : undefined}>
            <button
              type="button"
              onClick={() => seek(second)}
              className={`flex w-full gap-2.5 rounded-lg p-2 text-left leading-5 hover:bg-(--hover) ${i === current ? "bg-(--hover)" : "text-muted-foreground"}`}>
              <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${dots[tone]}`} />
              <span className="w-8 shrink-0 font-medium">{clock(second)}</span>
              <span className="text-pretty">{text}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
