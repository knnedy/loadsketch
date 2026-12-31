import type { CarryOn } from "@/lib/simulation/carry-on";
import { atMost, type Climb } from "@/lib/simulation/limits";
import type { Run, SizeKey } from "@/lib/simulation/recording";
import type { Remedy } from "@/lib/simulation/remedies";
import type { Frame } from "@/lib/simulation/types";
import type { Answer, Job, Setup } from "./jobs";

export type Recorder = ReturnType<typeof createRecorder>;

type Request = Job extends infer One ? (One extends Job ? Omit<One, "id"> : never) : never;

// Runs the engine away from the page, so editing and dragging never wait for
// it. The worker starts with the first job and again after `close`.
export function createRecorder() {
  let worker: Worker | null = null;
  let lastId = 0;
  const waiting = new Map<number, (answer: Answer) => void>();

  const drop = () => {
    for (const [id, answer] of waiting) answer({ id, kind: "dropped" });
    waiting.clear();
  };

  function ask(request: Request, onAnswer: (answer: Answer) => void) {
    if (!worker) {
      worker = new Worker(new URL("./recorder.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = ({ data }: MessageEvent<Answer>) => {
        const answer = waiting.get(data.id);
        if (data.kind !== "frames") waiting.delete(data.id);
        answer?.(data);
      };
      worker.onerror = drop;
    }
    const id = ++lastId;
    waiting.set(id, onAnswer);
    worker.postMessage({ ...request, id });
  }

  return {
    // Null when a newer recording replaced this one.
    record: (setup: Setup, climbing = false) =>
      new Promise<{ run: Run; climb: Climb | null } | null>((resolve) => {
        const frames: Frame[] = [];
        const graph = climbing ? atMost(setup.graph) : setup.graph;
        ask({ kind: climbing ? "climb" : "record", ...setup }, (answer) => {
          if (answer.kind === "frames") frames.push(...answer.frames);
          else if (answer.kind !== "run") resolve(null);
          else resolve({ run: { graph, frames, ...answer.run }, climb: answer.climb });
        });
      }),
    // Undefined when the diagram changed before the search was over.
    findSize: (key: SizeKey, node: string, watch: string, setup: Setup) =>
      new Promise<number | null | undefined>((resolve) => {
        ask({ kind: "size", key, node, watch, ...setup }, (answer) =>
          resolve(answer.kind === "size" ? answer.size : undefined),
        );
      }),
    // The same, for everything that would help a full database.
    findRemedies: (about: { keys: SizeKey[]; copies: boolean; node: string; watch: string }, setup: Setup) =>
      new Promise<Remedy[] | undefined>((resolve) => {
        ask({ kind: "remedies", ...about, ...setup }, (answer) =>
          resolve(answer.kind === "remedies" ? answer.remedies : undefined),
        );
      }),
    // The same, for retries that keep a component overloaded.
    findFewerRetries: (about: { node: string; links: string[] }, setup: Setup) =>
      new Promise<Remedy[] | undefined>((resolve) => {
        ask({ kind: "retries", ...about, ...setup }, (answer) =>
          resolve(answer.kind === "remedies" ? answer.remedies : undefined),
        );
      }),
    // The same, for the most traffic it keeps up with.
    findMost: (setup: Setup) =>
      new Promise<number | null | undefined>((resolve) => {
        ask({ kind: "most", ...setup }, (answer) =>
          resolve(answer.kind === "most" ? answer.most : undefined),
        );
      }),
    // The same, for the slowest call when nobody waits for it.
    findCarryOn: (summary: Run["summary"], setup: Setup) =>
      new Promise<CarryOn | null>((resolve) => {
        ask({ kind: "carryOn", summary, ...setup }, (answer) =>
          resolve(answer.kind === "carryOn" ? answer.found : null),
        );
      }),
    close: () => {
      worker?.terminate();
      worker = null;
      drop();
    },
  };
}
