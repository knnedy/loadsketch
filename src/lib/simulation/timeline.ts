import type { Findings, Target } from "./findings";
import type { LoadProfile } from "./load-profile";
import { clock } from "./recording";

export interface Moment {
  second: number;
  title: string;
  text?: string;
  tone: "hot" | "warm" | "ok" | "plain";
  // Where to look, for what happened at one place.
  target?: Target;
  // Can be left out of a short list. The first of these matter most.
  rank?: number;
}

const times = (factor: number) => `${Number(factor.toFixed(1))}×`;

function trafficMoments(load: LoadProfile, seconds: number): Moment[] {
  const at = (second: number, title: string): Moment => ({ second: Math.max(1, Math.round(second)), title, tone: "plain" });
  const moments: Moment[] = [];
  if (load.kind === "ramp" && load.from !== load.to) {
    const way = load.to > load.from ? "climb" : "fall";
    moments.push(at(load.startS, `Traffic starts to ${way}`), at(load.startS + load.durationS, `Traffic reaches ${times(load.to)}`));
  } else if ((load.kind === "spike" || load.kind === "step") && load.factor !== 1) {
    moments.push(at(load.startS, `Traffic ${load.factor > 1 ? "jumps" : "drops"} to ${times(load.factor)}`));
    if (load.kind === "spike") moments.push(at(load.startS + load.durationS, "Traffic is back to normal"));
  }
  return moments.filter(({ second }) => second <= seconds);
}

// The time has a place of its own in a timeline.
const untimed = (text: string, second: number) => text.replace(new RegExp(`,? (at|from) ${clock(second)}$`), "");

// Everything a run has to tell, in the order it happened. At the same
// second, what caused it comes first.
export function timelineOf(findings: Findings, load: LoadProfile, seconds: number, nameOf: (id: string) => string): Moment[] {
  const { problem, lasting, notes, growth } = findings;
  const moments = trafficMoments(load, seconds);
  const told = growth?.steps.some(({ second, tone }) => growth.id === problem?.id && second === problem.second && tone === "hot");
  if (problem && !told) {
    const { id, second, title, covered } = problem;
    moments.push({ second, title: untimed(title, second), tone: covered ? "warm" : "hot", target: { kind: "node", id } });
  }
  if (lasting) {
    const { id, second, because } = lasting;
    moments.push({ second, title: `${nameOf(id)} is still overloaded`, text: because, tone: "hot", target: { kind: "node", id } });
  }
  for (const { second, text, tone } of growth?.steps ?? []) {
    moments.push({ second, title: nameOf(growth!.id), text, tone, target: { kind: "node", id: growth!.id } });
  }
  notes.forEach(({ target, second, name, text, tone }, rank) =>
    moments.push({ second, title: name, text: untimed(text, second), tone, target, rank }),
  );
  return moments.sort((a, b) => a.second - b.second);
}
