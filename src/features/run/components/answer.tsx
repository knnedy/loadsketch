"use client";

import { Check, CircleAlert, LoaderCircle, TriangleAlert } from "lucide-react";
import { primary, secondary } from "@/components/controls";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useMessage, useReadOnly, useRun } from "../run-provider";
import { useFix, useGoTo } from "../use-run-actions";

const signs = { ok: Check, warm: CircleAlert, hot: TriangleAlert, busy: LoaderCircle };

interface Action {
  label: string;
  run: () => void;
  busy?: boolean;
}

interface Reply {
  tone: keyof typeof signs;
  title: string;
  why: string;
  next: Action | null;
  other: Action | null;
}

// What the run shows, in one sentence, and the next step.
export function useAnswer(): Reply {
  const { problem } = useRun((s) => s.findings);
  const readiness = useRun((s) => s.readiness);
  const summary = useRun((s) => s.run.summary);
  const pending = useRun((s) => s.pending);
  const fixing = useRun((s) => s.fixing);
  const bringBack = useRun((s) => s.bringBack);
  const setMessage = useRun((s) => s.setMessage);
  const message = useMessage();
  const readOnly = useReadOnly();
  const { undo } = useDiagram();
  const goTo = useGoTo();
  const fix = useFix();
  if (!summary && pending) {
    return {
      tone: "busy",
      title: "Working out the run",
      why: "Five minutes of traffic, a tenth of a second at a time.",
      next: null,
      other: null,
    };
  }
  if (!summary) {
    const issue = readiness.issues.find((item) => item.severity === "error");
    const id = issue?.nodeId;
    return {
      tone: "warm",
      title: issue ? "This can't run yet" : "Nothing to run yet",
      why: issue?.message ?? "Results show up here once traffic reaches something.",
      next: id ? { label: "Show me", run: () => goTo({ kind: "node", id }) } : null,
      other: null,
    };
  }
  let next: Action | null = null;
  const tooSmall = problem?.cause === "full" || problem?.cause === "timeout";
  if (tooSmall && !readOnly) {
    next = {
      label: fixing ? "Finding the right size" : "Find the right size",
      run: () => void fix(problem.id),
      busy: fixing !== null,
    };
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
      : { label: "OK", run: () => setMessage(null) };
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
  };
}

export function Sign({ tone, className = "" }: { tone: keyof typeof signs; className?: string }) {
  const Icon = signs[tone];
  return (
    <Icon
      aria-hidden
      className={`size-4.5 shrink-0 ${tone === "busy" ? "animate-spin text-muted-foreground motion-reduce:animate-none" : ""} ${className}`}
      style={tone === "busy" ? undefined : { color: `var(--${tone})` }}
    />
  );
}

export function Answer() {
  const { tone, title, why, next, other } = useAnswer();
  return (
    <>
      <h2 aria-live="polite" className="flex gap-2 pr-7 text-[15px] leading-5 font-semibold tracking-[-0.015em] text-balance">
        <Sign tone={tone} className="mt-px" />
        {title}
      </h2>
      <p role="status" className="mt-1.5 leading-4.5 text-pretty text-muted-foreground">
        {why}
      </p>
      {(next || other) && (
        <div className="mt-3 flex gap-2">
          {next && (
            <button type="button" disabled={next.busy} onClick={next.run} className={`${primary} h-8! disabled:opacity-60`}>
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
