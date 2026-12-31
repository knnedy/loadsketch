import { atMost, climbOf, climbTo, findLimits, type Climb } from "@/lib/simulation/limits";
import { searchCarryOn, type CarryOn } from "@/lib/simulation/carry-on";
import type { LoadProfile } from "@/lib/simulation/load-profile";
import {
  record,
  searchSize,
  type Run,
  type SizeKey,
  type Work,
} from "@/lib/simulation/recording";
import { searchFewerRetries } from "@/lib/simulation/fewer-retries";
import { searchRemedies, type Remedy } from "@/lib/simulation/remedies";
import type { Outage } from "@/lib/simulation/run-settings";
import { searchMost } from "@/lib/simulation/traffic";
import type { Frame, SimGraph } from "@/lib/simulation/types";

export interface Setup {
  graph: SimGraph;
  load: LoadProfile;
  outages: Outage[];
}

export type Job = Setup & { id: number } & (
    | { kind: "record" }
    // Finds the limits, then records traffic climbing past the first.
    | { kind: "climb" }
    // The most traffic that nothing turns away.
    | { kind: "most" }
    // The same run without the wait for its slowest call.
    | { kind: "carryOn"; summary: Run["summary"] }
    | { kind: "size"; key: SizeKey; node: string; watch?: string }
    // Everything that would help a full database.
    | { kind: "remedies"; keys: SizeKey[]; copies: boolean; node: string; watch?: string }
    // The same run with fewer retries on these links.
    | { kind: "retries"; node: string; links: string[] }
  );

// Frames are sent as they are ready, so a long run never arrives as one lump.
export type Answer = { id: number } & (
  | { kind: "frames"; frames: Frame[] }
  | { kind: "run"; run: Omit<Run, "graph" | "frames">; climb: Climb | null }
  | { kind: "size"; size: number | null }
  | { kind: "remedies"; remedies: Remedy[] }
  | { kind: "most"; most: number | null }
  | { kind: "carryOn"; found: CarryOn | null }
  | { kind: "dropped" }
);

const SLICE_MS = 30;
const breathe = () => new Promise((resolve) => setTimeout(resolve));

// Works through jobs one by one. A new recording drops everything asked for
// before it, because the diagram has changed since.
export function createJobs(send: (answer: Answer) => void) {
  let latest = 0;
  let queue = Promise.resolve();

  async function finish<T>(
    work: Work<T>,
    current: () => boolean,
    onSlice: (frames: Frame[]) => void = () => {},
  ): Promise<{ value: T } | null> {
    let started = performance.now();
    let frames: Frame[] = [];
    let next = work.next();
    while (!next.done) {
      frames.push(next.value);
      if (performance.now() - started >= SLICE_MS) {
        onSlice(frames);
        frames = [];
        await breathe();
        if (!current()) return null;
        started = performance.now();
      }
      next = work.next();
    }
    onSlice(frames);
    return { value: next.value };
  }

  async function handle(job: Job, asked: number) {
    const { id, graph, load, outages } = job;
    const current = () => latest === asked;
    if (!current()) return send({ id, kind: "dropped" });
    if (job.kind === "size") {
      const work = searchSize(job.key, job.node, graph, load, outages, job.watch);
      const done = await finish(work, current);
      send(done ? { id, kind: "size", size: done.value } : { id, kind: "dropped" });
      return;
    }
    if (job.kind === "remedies") {
      const done = await finish(searchRemedies({ ...job, id: job.node }, graph, load, outages), current);
      send(done ? { id, kind: "remedies", remedies: done.value } : { id, kind: "dropped" });
      return;
    }
    if (job.kind === "retries") {
      const done = await finish(searchFewerRetries({ id: job.node, links: job.links }, graph, load, outages), current);
      send(done ? { id, kind: "remedies", remedies: done.value } : { id, kind: "dropped" });
      return;
    }
    if (job.kind === "most") {
      const done = await finish(searchMost(graph, load), current);
      send(done ? { id, kind: "most", most: done.value } : { id, kind: "dropped" });
      return;
    }
    if (job.kind === "carryOn") {
      const done = await finish(searchCarryOn(job, load, outages), current);
      send(done ? { id, kind: "carryOn", found: done.value } : { id, kind: "dropped" });
      return;
    }
    const climbs = job.kind === "climb";
    const found = climbs ? await finish(findLimits(graph), current) : null;
    if (climbs && !found) return send({ id, kind: "dropped" });
    const work = found
      ? record(atMost(graph), climbTo(found.value))
      : record(graph, load, outages);
    const done = await finish(work, current, (frames) =>
      send({ id, kind: "frames", frames }),
    );
    if (!done) return send({ id, kind: "dropped" });
    const { summary, looped } = done.value;
    const climb = found && climbOf(found.value, climbTo(found.value), done.value);
    send({ id, kind: "run", run: { summary, looped }, climb });
  }

  return (job: Job) => {
    if (job.kind === "record" || job.kind === "climb") latest = job.id;
    const asked = latest;
    queue = queue.then(() => handle(job, asked));
    return queue;
  };
}
