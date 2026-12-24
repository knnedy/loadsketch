"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronRight, TriangleAlert } from "lucide-react";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { usePlusContext } from "./use-plus";

const percent = (share: number) =>
  `${share < 1 ? Math.min(99.9, Math.round(share * 1000) / 10) : 100}%`;

// The answer to "what breaks, when and why", and the way to fix it.
export function Results() {
  const { findings, labels, run, showProblemAt, fix, fixed, undo, tall } =
    usePlusContext();
  const [open, setOpen] = useState(!tall);
  const { problem, notes } = findings;
  const Sign = problem ? TriangleAlert : Check;
  const title = run.problem ?? problem?.title ?? "Everything keeps up";
  const more = open && !run.problem;
  return (
    <section
      aria-label="What happened in this run"
      className="panel w-[21.5rem] max-w-full text-[13px] leading-5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-start gap-2.5 rounded-[inherit] px-4 py-3 text-left text-sm font-semibold">
        <Sign
          aria-hidden
          className="mt-0.5 size-4 shrink-0"
          style={{ color: problem ? "var(--hot)" : "var(--ok)" }}
        />
        <span aria-live="polite" className="flex-1">
          {title}
        </span>
        <ChevronDown
          aria-hidden
          className={`mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>
      {more && (
        <div className="px-4 pb-3">
          {problem ? (
            <>
              <p className="text-muted-foreground">{problem.why}</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => fix(problem.id)}
                  className="press h-8 rounded-lg bg-primary px-3 font-medium text-primary-foreground hover:opacity-90">
                  Find the right size
                </button>
                <button
                  type="button"
                  onClick={() => showProblemAt(problem.id, problem.second)}
                  className="press h-8 rounded-lg px-3 font-medium hover:bg-(--hover)">
                  Show me
                </button>
              </div>
            </>
          ) : (
            <p className="text-muted-foreground">
              Every request in this run was answered or safely queued.
            </p>
          )}
          {fixed && (
            <p role="status" className="mt-3 flex items-start justify-between gap-3">
              {fixed.text}
              <button
                type="button"
                onClick={undo}
                className="press shrink-0 font-medium text-primary hover:underline">
                Undo
              </button>
            </p>
          )}
          {notes.length > 0 && (
            <ul className="-mx-2 mt-3 border-t pt-2">
              {notes.slice(0, 3).map((note) => (
                <li key={note.id}>
                  <button
                    type="button"
                    onClick={() => showProblemAt(note.id, note.second)}
                    className="group flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-left hover:bg-(--hover)">
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: `var(--${note.tone}-fill)` }}
                    />
                    <span className="truncate font-medium">
                      {labels.get(note.id)}
                    </span>
                    <span className="ml-auto shrink-0 text-muted-foreground">
                      {note.text}
                    </span>
                    <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {problem && (
            <p className="mt-2 border-t pt-2.5 text-muted-foreground [@media(max-height:820px)]:hidden">
              {percent(findings.answered)} answered,{" "}
              {formatRateCompact(findings.lost)} lost in 5 minutes
            </p>
          )}
        </div>
      )}
    </section>
  );
}
