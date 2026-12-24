"use client";

import { Check, CircleAlert, TriangleAlert } from "lucide-react";
import { primary, secondary } from "../panel/controls";
import { useWorkspace } from "../use-workspace";

interface Action {
  label: string;
  run: () => void;
}

// What the run shows, in one sentence, and the next step.
export function useAnswer() {
  const { findings, readiness, run, message, fix, bringBack, goTo, undo, dismiss } =
    useWorkspace();
  const { problem } = findings;
  if (!run.summary) {
    const issue = readiness.issues.find((item) => item.severity === "error");
    const id = issue?.nodeId;
    return {
      tone: "warm",
      title: issue ? "This can't run yet" : "Nothing to run yet",
      why: issue?.message ?? "Results show up here once traffic reaches something.",
      next: id ? { label: "Show me", run: () => goTo({ kind: "node", id }) } : null,
      other: null,
    } as const;
  }
  let next: Action | null = null;
  if (problem?.cause === "full" || problem?.cause === "timeout") {
    next = { label: "Find the right size", run: () => fix(problem.id) };
  } else if (problem?.cause === "down") {
    next = { label: "Bring it back", run: () => bringBack(problem.id) };
  }
  let other: Action | null = problem && {
    label: "Show me",
    run: () => goTo({ kind: "node", id: problem.id }, problem.second),
  };
  if (message) {
    other = message.changed
      ? { label: "Undo", run: undo }
      : { label: "OK", run: dismiss };
    if (!message.changed) next = null;
  }
  return {
    tone: problem ? "hot" : "ok",
    title: problem?.title ?? "Everything keeps up",
    why:
      message?.text ??
      problem?.why ??
      "Every request was answered or safely queued. Try a bigger spike, or take something down.",
    next,
    other,
  } as const;
}

const signs = { ok: Check, warm: CircleAlert, hot: TriangleAlert };

export function Sign({ tone, className = "" }: { tone: keyof typeof signs; className?: string }) {
  const Icon = signs[tone];
  return (
    <Icon aria-hidden className={`size-4.5 shrink-0 ${className}`} style={{ color: `var(--${tone})` }} />
  );
}

export function Answer() {
  const { tone, title, why, next, other } = useAnswer();
  return (
    <>
      <h2 aria-live="polite" className="flex gap-2.5 text-[17px] leading-5.5 font-semibold tracking-[-0.015em] text-balance">
        <Sign tone={tone} className="mt-0.5" />
        {title}
      </h2>
      <p role="status" className="mt-1.5 leading-4.5 text-pretty text-muted-foreground">
        {why}
      </p>
      {(next || other) && (
        <div className="mt-3 flex gap-2">
          {next && (
            <button type="button" onClick={next.run} className={`${primary} h-8!`}>
              {next.label}
            </button>
          )}
          {other && (
            <button type="button" onClick={other.run} className={`${secondary} h-8!`}>
              {other.label}
            </button>
          )}
        </div>
      )}
    </>
  );
}
