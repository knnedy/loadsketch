import type { LoadProfile } from "@/lib/simulation/load-profile";
import {
  record,
  searchSize,
  type Run,
  type SizeKey,
  type Work,
} from "@/lib/simulation/recording";
import type { Outage } from "@/lib/simulation/run-settings";
import type { Frame, SimGraph } from "@/lib/simulation/types";

export interface Setup {
  graph: SimGraph;
  load: LoadProfile;
  outages: Outage[];
}

export type Job = Setup & { id: number } & (
    | { kind: "record" }
    | { kind: "size"; key: SizeKey; node: string; watch?: string }
  );

// Frames are sent as they are ready, so a long run never arrives as one lump.
export type Answer = { id: number } & (
  | { kind: "frames"; frames: Frame[] }
  | { kind: "run"; run: Omit<Run, "graph" | "frames"> }
  | { kind: "size"; size: number | null }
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
    const done = await finish(record(graph, load, outages), current, (frames) =>
      send({ id, kind: "frames", frames }),
    );
    if (!done) return send({ id, kind: "dropped" });
    const { summary, looped } = done.value;
    send({ id, kind: "run", run: { summary, looped } });
  }

  return (job: Job) => {
    if (job.kind === "record") latest = job.id;
    const asked = latest;
    queue = queue.then(() => handle(job, asked));
    return queue;
  };
}
