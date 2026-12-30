"use client";

import { useMemo } from "react";
import { Check, CircleAlert, Gauge, LoaderCircle, TriangleAlert } from "lucide-react";
import { primary, secondary } from "@/components/controls";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { reached, roomToTry, type Limit } from "@/lib/simulation/limits";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { clock } from "@/lib/simulation/recording";
import { isPart } from "@/lib/topology/kinds";
import { USUAL_GOAL } from "@/lib/simulation/goal";
import { goalTime, partsOf } from "@/lib/simulation/goal-text";
import { blameFor } from "@/lib/simulation/reach";
import { slownessOf } from "@/lib/simulation/slowness";
import { useClimb, useGoal, useMessage, useReadOnly, useRun } from "../run-provider";
import { isEarly } from "../store/run-store";
import { useGoTo, useMakeRoom } from "../use-run-actions";
import { hasWays } from "../use-fix";
import { FixButton, type Fix } from "./fix-button";

const signs = { ok: Check, warm: CircleAlert, hot: TriangleAlert, busy: LoaderCircle, limit: Gauge };
const inks = { ok: "var(--ok)", warm: "var(--warm)", hot: "var(--hot)", busy: undefined, limit: "var(--primary)" };

interface Action {
  label: string;
  run: () => void;
  busy?: boolean;
  // Finding a size, which can end in a choice.
  grow?: Fix;
}

// The next step, wherever the results are shown.
export function NextStep({ step, className }: { step: Action; className: string }) {
  if (step.grow) return <FixButton {...step.grow} className={className} />;
  return (
    <button type="button" disabled={step.busy} onClick={step.run} className={`${className} disabled:opacity-60`}>
      {step.label}
    </button>
  );
}

const missing = { client: "Add a Client", link: "Link them", next: "Add a component" };

interface Reply {
  // Nothing has broken yet, and it doesn't say that something will.
  early?: boolean;
  tone: keyof typeof signs;
  title: string;
  // Goes on with the title where the figures don't fit.
  figure?: string;
  why: string;
  next: Action | null;
  other: Action | null;
}

const verdicts = {
  met: { tone: "ok", title: "Meets your goal" },
  missed: { tone: "hot", title: "Misses your goal" },
  close: { tone: "warm", title: "Too close to call" },
} as const;

// What the run says about the goal, what is in the way and where more room would help.
function useVerdict() {
  const goal = useGoal();
  const run = useRun((s) => s.run);
  const names = useRun((s) => s.names);
  const { problem, calm } = useRun((s) => s.findings);
  const result = goal?.result;
  const blame = useMemo(() => (result ? blameFor(run, result) : null), [result, run]);
  const slowest = blame?.why === "slow" ? blame.id : null;
  const target = useTopologyStore((s) => {
    if (!blame || blame.grow) return blame?.grow ?? null;
    // More room doesn't help a slow database, but asking it less does.
    return s.nodes.some((node) => node.id === slowest && isPart(node) && hasWays(node.data)) ? slowest : null;
  });
  if (!goal) return null;
  const { verdict } = goal.result;
  const figure = `${partsOf(goal.result).inTime} within ${goalTime(goal.goal.ms)}`;
  const shared = { ...verdicts[verdict], figure };
  if (verdict === "met") {
    const why = problem ? `Still, ${problem.title}. ${problem.why}` : `${calm.title}. ${calm.why}`;
    return { ...shared, why, target: null, show: null, goal: goal.goal };
  }
  const latency = run.summary?.latency;
  const because =
    blame?.why === "slow" && latency
      ? `${names.get(blame.id)} takes ${latency.path.length > 1 ? "the longest" : "all of the time"}. ${slownessOf(latency)!.why}`
      : problem
        ? `${problem.title}. ${problem.why}`
        : "";
  const why =
    blame?.why === "tight"
      ? `${names.get(blame.id)} has little room to spare. A short burst could fill it up, and averages don’t show those.`
      : verdict === "close"
        ? `So near your goal that our numbers can’t tell. ${because}`
        : because;
  const show = blame && {
    id: blame.id,
    second: (blame.why === "lost" ? problem?.second : latency?.peak.at) ?? 1,
  };
  return {
    ...shared,
    why,
    target,
    show,
    goal: goal.goal,
  };
}

// Rounded down, so it never promises more than there is.
export function timesNow(factor: number) {
  const shown = factor < 10 ? Math.floor(factor * 10) / 10 : Math.floor(factor);
  return `${shown.toLocaleString("en")}×`;
}

function limitText(limits: Limit[], nameOf: (id: string) => string) {
  const [limit] = limits;
  const names = [...new Set(reached(limits).map(({ id }) => nameOf(id)))];
  const name = names.length > 2 ? `${names[0]} and ${names.length - 1} others` : names.join(" and ");
  const now = limit.rate / limit.factor;
  const against =
    limit.factor < 0.95
      ? `That is less than the ${formatRateCompact(now)} you send now.`
      : limit.factor < 1.05
        ? "That is what you send now."
        : `That is ${timesNow(limit.factor)} what you send now.`;
  const after =
    limit.kind === "rate" ? `${name} turn${names.length > 1 ? "" : "s"} the rest away` : `${name} can't keep up`;
  return `${against} After that, ${after}.`;
}

// What the run shows, in one sentence, and the next step.
export function useAnswer(): Reply {
  const { problem, calm } = useRun((s) => s.findings);
  const readiness = useRun((s) => s.readiness);
  const summary = useRun((s) => s.run.summary);
  const pending = useRun((s) => s.pending);
  const bringBack = useRun((s) => s.bringBack);
  const outages = useRun((s) => s.outages);
  const setMessage = useRun((s) => s.setMessage);
  const message = useMessage();
  const readOnly = useReadOnly();
  const early = useRun(isEarly);
  const second = useRun((s) => s.second);
  const load = useRun((s) => s.tested.profile);
  // Opened, the results hold nothing back.
  const showRun = useTopologyStore((s) => s.showRun);
  const { undo, letTrafficIn, toggleResults } = useDiagram();
  const goTo = useGoTo();
  const makeRoom = useMakeRoom();
  const { climb, rising } = useClimb();
  const climbing = useRun((s) => s.climbing);
  // A rate it was set to let through is only a number to change.
  const choice = useTopologyStore((s) => {
    const full = reached(climb?.limits ?? []).filter(({ kind }) => kind !== "rate").map(({ id }) => id);
    return s.nodes.find((node) => full.includes(node.id) && isPart(node) && hasWays(node.data))?.id;
  });
  const graph = useRun((s) => s.graph);
  const names = useRun((s) => s.names);
  const findLimit = useRun((s) => s.findLimit);
  const verdict = useVerdict();
  const setGoal = useRun((s) => s.setGoal);
  if ((!summary && pending) || (climb && !climbing)) {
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
      next:
        issue?.fix && !readOnly
          ? { label: missing[issue.fix], run: letTrafficIn }
          : id
            ? { label: "Show me", run: () => goTo({ kind: "node", id }) }
            : null,
      other: null,
    };
  }
  const undoIt = message?.changed ? { label: "Undo", run: undo } : null;
  if (climb) {
    const [first] = climb.limits;
    if (rising) {
      return {
        tone: "limit",
        title: "Raising the traffic",
        why: "Until something can't keep up.",
        next: null,
        other: null,
      };
    }
    // What it found is about the design before this change.
    if (pending) {
      return { tone: "busy", title: "Looking for the new limit", why: message?.text ?? "Something changed.", next: null, other: null };
    }
    if (!first) {
      return {
        tone: "limit",
        title: "Nothing here has a limit",
        why: "No component gets any traffic that could fill it up.",
        next: null,
        other: undoIt,
      };
    }
    return {
      tone: "limit",
      title: `Handles up to ${formatRateCompact(first.rate)} requests a second`,
      why: [message?.text, limitText(climb.limits, (id) => names.get(id) ?? "")].filter(Boolean).join(" "),
      next: readOnly
        ? null
        : choice
          ? { label: "Make room for more", run: () => {}, grow: { id: choice, room: roomToTry(graph, climb.limits, choice).rate } }
          : { label: "Make room for more", run: makeRoom },
      other: undoIt,
    };
  }
  if (early && !message && !showRun) {
    return {
      early: true,
      tone: "ok",
      title: "All fine so far",
      why:
        load.kind === "constant"
          ? "Everyone gets an answer."
          : second < load.startS
            ? `More traffic arrives at ${clock(load.startS)}.`
            : "More traffic is arriving.",
      next: null,
      other: null,
    };
  }
  let next: Action | null = null;
  const change = problem?.fix;
  const slowed = outages.some(({ id, slow }) => slow && id === change?.id);
  if (problem && change?.kind === "grow" && !readOnly) {
    next = { label: "Find the right size", run: () => {}, grow: { id: change.id, watch: problem.id } };
  } else if (change?.kind === "revive" && verdict?.title !== verdicts.met.title) {
    next = { label: slowed ? "Back to full speed" : "Bring it back", run: () => bringBack(change.id) };
  }
  let other: Action | null = problem && {
    label: "Show me",
    run: () => goTo({ kind: "node", id: problem.id }, problem.second),
  };
  // A set error rate is not something more room would change.
  if (!next && summary.generated > 0 && (!problem || problem.cause === "errors")) {
    next = {
      label: climbing ? "Finding its limit" : "Find its limit",
      run: findLimit,
      busy: climbing,
    };
  }
  // Nothing broke, so the next question is whether that is good enough.
  if (!verdict && !problem && !showRun && summary.generated > 0) {
    other = {
      label: "Set a goal",
      run: () => {
        setGoal(USUAL_GOAL);
        toggleResults();
      },
    };
  }
  if (verdict && verdict.title !== verdicts.met.title) {
    const { target, show, goal } = verdict;
    if (next?.grow || change?.kind !== "revive") {
      next = target && !readOnly ? { label: "Find the right size", run: () => {}, grow: { id: target, goal } } : null;
    }
    other = show && { label: "Show me", run: () => goTo({ kind: "node", id: show.id }, show.second) };
  }
  if (message) {
    other = undoIt ?? { label: "OK", run: () => setMessage(null) };
    if (!message.changed) next = null;
  }
  return {
    ...(verdict && { figure: verdict.figure }),
    tone: verdict ? verdict.tone : problem ? (problem.covered ? "warm" : "hot") : summary.generated > 0 ? "ok" : "warm",
    title: verdict?.title ?? problem?.title ?? calm.title,
    why:
      message?.text ??
      verdict?.why ??
      problem?.why ??
      calm.why,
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
      style={{ color: inks[tone] }}
    />
  );
}

export function Answer() {
  const { tone, title, why, next, other } = useAnswer();
  return (
    <>
      <h2 aria-live="polite" className="flex gap-2 pr-8 text-[17px] leading-6 font-semibold tracking-[-0.015em] text-balance">
        <Sign tone={tone} className="mt-0.75" />
        {title}
      </h2>
      <p role="status" className="mt-1.5 leading-5 text-pretty text-muted-foreground">
        {why}
      </p>
      {(next || other) && (
        <div className="mt-3 flex gap-2">
          {next && <NextStep step={next} className={`${primary} h-9!`} />}
          {other && (
            <button type="button" onClick={other.run} className={`${secondary} h-9!`}>
              {other.label}
            </button>
          )}
        </div>
      )}
    </>
  );
}
