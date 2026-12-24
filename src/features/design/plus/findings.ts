import { formatRateCompact } from "@/lib/simulation/capacity";
import type { LoadProfile } from "@/lib/simulation/load-profile";
import type { SimNode } from "@/lib/simulation/types";
import {
  clock,
  findCapacity,
  roundUp,
  type Run,
  type RunInput,
} from "../scene";

const NEAR_LIMIT = 0.8;
const WORTH_NOTING = 1;

export interface Problem {
  id: string;
  // The second it starts, to jump to.
  second: number;
  title: string;
  why: string;
}

export interface Note {
  id: string;
  second: number;
  text: string;
  tone: "hot" | "warm";
}

export interface Findings {
  problem: Problem | null;
  // Everything else that failed, waited or came close, worst first.
  notes: Note[];
  answered: number;
  lost: number;
}

// Running at exactly the limit breaks on the next small rise, so a suggested
// size leaves about a quarter free.
const ROOM_TO_SPARE = 1.3;

export function comfortableCapacity(
  id: string,
  input: RunInput,
  profile: LoadProfile,
) {
  const least = findCapacity(id, input, profile);
  return least && roundUp(least * ROOM_TO_SPARE);
}

const rate = (value: number) => `${formatRateCompact(value)}/s`;
const seconds = (value: number) =>
  value === 1 ? "1 second" : `${value} seconds`;

export const limitOf = ({ capacity, instances }: SimNode) =>
  capacity * instances;

function whyOf(config: SimNode, run: Run, failedAt: number) {
  const limit = limitOf(config);
  const offered = run.frames.map((f) => f.nodes[config.id]?.offered ?? 0);
  const peak = Math.max(...offered);
  if (!Number.isFinite(limit) || peak <= limit) return "";
  const start = offered.findIndex((value) => value > limit);
  const filling = Math.max(1, failedAt - start);
  const line = config.buffer
    ? ` The ${formatRateCompact(config.buffer)} requests it can keep waiting filled up in ${seconds(filling)}.`
    : " It has no waiting line, so the rest is refused at once.";
  return `It gets up to ${rate(peak)} but can handle ${rate(limit)}.${line}`;
}

// Turns a finished run into what a person needs to know, worst first.
export function findingsOf(run: Run, labels: Map<string, string>): Findings {
  const { summary, frames, configs } = run;
  if (!summary) return { problem: null, notes: [], answered: 1, lost: 0 };

  const configOf = new Map(configs.map((config) => [config.id, config]));
  const peakSecond = (id: string, pick: "utilization" | "queue") => {
    let best = 0;
    frames.forEach((frame, i) => {
      if (frame.nodes[id][pick] > frames[best].nodes[id][pick]) best = i;
    });
    return best + 1;
  };

  const failing = summary.nodes
    .filter((node) => node.firstRefusedAt !== null)
    .sort((a, b) => a.firstRefusedAt! - b.firstRefusedAt!);
  const [first, ...others] = failing;
  const failed = new Set(failing.map((node) => node.id));

  const notes: Note[] = others.map((node) => ({
    id: node.id,
    second: Math.ceil(node.firstRefusedAt!),
    text: `Loses ${formatRateCompact(node.refused)} from ${clock(node.firstRefusedAt!)}`,
    tone: "hot",
  }));
  for (const node of summary.nodes) {
    if (failed.has(node.id)) continue;
    if (node.isQueue && node.peakQueue >= WORTH_NOTING) {
      notes.push({
        id: node.id,
        second: peakSecond(node.id, "queue"),
        text: `Up to ${formatRateCompact(node.peakQueue)} waiting`,
        tone: "warm",
      });
    }
  }
  const busy = summary.nodes
    .filter(
      (node) =>
        !failed.has(node.id) &&
        !node.isQueue &&
        node.peakUtilization >= NEAR_LIMIT,
    )
    .sort((a, b) => b.peakUtilization - a.peakUtilization);
  for (const node of busy) {
    notes.push({
      id: node.id,
      second: peakSecond(node.id, "utilization"),
      text: `${Math.round(node.peakUtilization * 100)}% busy at most`,
      tone: "warm",
    });
  }

  const at = first ? Math.ceil(first.firstRefusedAt!) : 0;
  return {
    problem: first
      ? {
          id: first.id,
          second: at,
          title: `${labels.get(first.id)} runs out of room at ${clock(at)}`,
          why: whyOf(configOf.get(first.id)!, run, at),
        }
      : null,
    notes,
    answered: summary.successRate,
    lost: summary.dropped + summary.lost,
  };
}
