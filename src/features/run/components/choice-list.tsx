"use client";

import type { ReactNode } from "react";

export interface Choice {
  label: string;
  // What it means, where there is room for it.
  says: string;
  icon: ReactNode;
  // Null for what doesn't help, which then says why.
  run: (() => void) | null;
}

const row = "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground";

// Each choice with what it means, because the names alone don't say what they do.
export function ChoiceList({ choices, onDone, className = "" }: { choices: Choice[]; onDone?: () => void; className?: string }) {
  return (
    <ul className={className}>
      {choices.map(({ label, says, icon, run }, i) => {
        const text = (
          <>
            {icon}
            <span className="min-w-0">
              <span className={`block text-sm leading-5 font-medium ${run ? "" : "text-muted-foreground"}`}>{label}</span>
              <span className="block text-xs leading-4 text-pretty text-muted-foreground">{says}</span>
            </span>
          </>
        );
        return (
          // A line between what helps and what doesn't.
          <li key={label} className={!run && choices[i - 1]?.run ? "mt-1.5 border-t pt-1.5" : ""}>
            {run ? (
              <button
                type="button"
                onClick={() => {
                  run();
                  onDone?.();
                }}
                className={`press ${row} outline-none hover:bg-(--hover) focus-visible:bg-(--hover)`}>
                {text}
              </button>
            ) : (
              <div className={row}>{text}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
