import { cacheAt, missingCache } from "./cache";
import { idleCopies, partLeft } from "./copies";
import { byPlaces } from "./hold";
import { lastingIn, type Lasting } from "./lasting";
import { asIn, timesSlower } from "./slow";
import { behindIn, calmOf, leftText, type Calm } from "./verdict";
import { mostCopies, scales } from "@/lib/simulation/autoscale";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { isAsyncEdge } from "@/lib/simulation/graph";
import { formatLatency } from "@/lib/simulation/latency-display";
import { growthOf, type Growth } from "@/lib/simulation/growth";
import type { NodeSummary } from "@/lib/simulation/summary";
import type { Frame, NodeFrame, SimGraph, SimNode } from "@/lib/simulation/types";
import { clock, limitOf, perSecond, type Run } from "./recording";

const NEAR_LIMIT = 0.8;
const WORTH_NOTING = 1;
const VISIBLE_RATE = 0.5;
// The share of jobs that has to fail before it is part of the reason.
const NOTICEABLE = 0.1;

export type Cause = "down" | "limit" | "timeout" | "full" | "late" | "errors" | "behind";
export type Target = { kind: "node" | "edge"; id: string };

export interface Problem {
  id: string;
  // The second it starts, to jump to.
  second: number;
  cause: Cause;
  title: string;
  why: string;
  // What to change so it doesn't happen, when that is something simple.
  fix: { kind: "grow" | "revive"; id: string } | null;
  // Nothing was lost: failed calls were tried again, or messages still wait.
  covered?: boolean;
}

export interface Note {
  target: Target;
  second: number;
  name: string;
  text: string;
  tone: "hot" | "warm";
}

export interface Findings {
  problem: Problem | null;
  // What stays overloaded after the spike or outage that started it.
  lasting: Lasting | null;
  // What to say when nothing went wrong.
  calm: Calm;
  // Everything else that failed, waited or came close, worst first.
  notes: Note[];
  // How a component added copies by itself, if one did.
  growth: Growth | null;
  answered: number;
  // Requests without an answer, and messages lost after a hand-off.
  lost: number;
}

// There is no such thing as part of a request.
const count = (value: number) => formatRateCompact(Math.round(value));
const seconds = (value: number) =>
  value === 1 ? "1 second" : `${value} seconds`;

// Why a component is refusing requests at one moment.
export function causeOf(now: NodeFrame): Cause {
  if (now.unavailable >= VISIBLE_RATE) return "down";
  if (now.limited >= VISIBLE_RATE) return "limit";
  if (now.timedOut >= VISIBLE_RATE) return "timeout";
  return now.dropped >= VISIBLE_RATE ? "full" : "errors";
}

// `ending` is said instead of how the line filled up.
function whyFull(given: SimNode, { frames }: Run, failedAt: number, ending?: string) {
  const offered = frames.map(({ nodes }) => nodes[given.id].offered);
  const now = frames[failedAt - 1].nodes[given.id];
  const config = asIn(given, now);
  const limit = limitOf(config, now);
  const peak = Math.max(...offered);
  if (peak <= limit) return ending ?? "";
  // It only got this limit when it was slowed down.
  const slowSince = now.slow ? frames.findLastIndex(({ nodes }, i) => i < failedAt && !nodes[given.id].slow) + 1 : 0;
  const start = Math.max(slowSince, offered.findIndex((value) => value > limit));
  const filling = Math.max(1, failedAt - start);
  const line = ending
    ? ` ${ending}`
    : config.buffer
    ? ` The ${count(config.buffer)} requests it can keep waiting filled up in ${seconds(filling)}.`
    : " It has no waiting line, so the rest is refused at once.";
  const why = byPlaces(config)
    ? `, because it takes ${count(config.atOnce)} at once${config.instances > 1 ? " per copy" : ""}, ${formatLatency(config.latencyMs)} each`
    : "";
  const writes = Math.round((1 - (now.reading ?? 1)) * 100);
  const shared = writes > 0 ? ` Every copy has to do each write, and ${writes}% of these are writes.` : "";
  return `It gets up to ${perSecond(peak)} but can handle ${perSecond(limit)}${why}.${shared}${line}`;
}

const copiesText = (value: number) => (value === 1 ? "1 copy" : `${count(value)} copies`);

// A component that adds copies either ran out of copies to add, or got them
// too late.
function whyNotEnough(config: SimNode, run: Run, second: number) {
  const nodes = run.frames.map((frame) => frame.nodes[config.id]);
  const refused = run.summary!.nodes.find(({ id }) => id === config.id)!.refused;
  const most = Math.max(...nodes.map((node) => node.copies ?? 0));
  const now = nodes[second - 1];
  const copies = now.copies ?? config.instances;
  const peak = `It gets up to ${perSecond(Math.max(...nodes.map(({ offered }) => offered)))}.`;
  const has = `${copiesText(copies)}, which can handle ${perSecond(limitOf(config, now))}`;
  if (copies >= mostCopies(config)) return `${peak} It already had its most, ${has}.`;
  if (most <= copies) return `${peak} It had ${has}. No new copy was ready before the end.`;
  return `It adds copies by itself, but new ones take time to start. ${count(refused)} requests were lost.`;
}

// Follows calls to whatever keeps them waiting longest.
function whatIsSlow(id: string, { nodes, edges }: SimGraph, frame: Frame): string {
  const configs = new Map(nodes.map((node) => [node.id, node]));
  let at = id;
  for (const seen = new Set([id]); ; seen.add(at)) {
    const slowest = edges
      .filter((edge) => edge.source === at && edge.share > 0 && !isAsyncEdge(edge, configs.get(at)))
      .map(({ target }) => ({ target, ms: frame.nodes[target].latencyMs }))
      .sort((a, b) => b.ms - a.ms)[0];
    // Its own time is more than that of anything it calls.
    if (!slowest || seen.has(slowest.target)) return at;
    if (at !== id && frame.nodes[at].ownLatencyMs >= slowest.ms) return at;
    at = slowest.target;
  }
}

const ALL_TAKEN = 0.95;

// Every place is taken by a request that waits for something else, while the
// component itself could do more.
const isStuck = (config: SimNode, now: NodeFrame) =>
  now.held !== undefined &&
  now.places !== undefined &&
  now.held >= now.places * ALL_TAKEN &&
  now.served < limitOf(config, now) * ALL_TAKEN;

function whyStuck(config: SimNode, run: Run, second: number, nameOf: (id: string) => string) {
  const frame = run.frames[second - 1];
  const now = frame.nodes[config.id];
  const slow = whatIsSlow(config.id, run.graph, frame);
  const places = count(now.places!);
  if (slow === config.id) {
    return `It can hold ${places} requests at once and each takes ${formatLatency(now.ownLatencyMs)}, so it finishes ${perSecond(now.served)} at most.`;
  }
  const { latencyMs } = frame.nodes[slow];
  // The cause comes first, because a narrow window cuts off the end.
  return `Waiting for ${nameOf(slow)} takes up all ${places} requests it can hold at once. ${nameOf(slow)} takes ${formatLatency(latencyMs)} to answer.`;
}

// Follows failed calls to where they start.
function whatFails(id: string, { nodes, edges }: SimGraph, frame: Frame): string {
  const configs = new Map(nodes.map((node) => [node.id, node]));
  const seen = new Set([id]);
  for (const at of seen) {
    const worst = edges
      .filter((edge) => edge.source === at && edge.share > 0 && !isAsyncEdge(edge, configs.get(at)))
      .map(({ target }) => ({ target, success: frame.nodes[target].success }))
      .sort((a, b) => a.success - b.success)[0];
    if (!worst || worst.success > 1 - NOTICEABLE) return at;
    seen.add(worst.target);
  }
  return [...seen].at(-1)!;
}

const partitionsText = ({ partitions }: SimNode, copies: number) =>
  `It has ${partitions === 1 ? "1 partition" : `${count(partitions)} partitions`}, so only ${count(partitions)} of the ${count(copies)} copies get work.`;

// A queue fills up because of whoever reads from it, unless it gets more
// than it can move itself.
function whyQueueFull(
  config: SimNode,
  run: Run,
  failedAt: number,
  nameOf: (id: string) => string,
  ending?: string,
): Pick<Problem, "why" | "fix"> {
  const { edges, nodes } = run.graph;
  const configs = new Map(nodes.map((node) => [node.id, node]));
  const frame = run.frames[failedAt - 1];
  const readers = edges
    .filter((edge) => edge.source === config.id && edge.share > 0)
    .map((edge) => ({
      id: edge.target,
      config: configs.get(edge.target)!,
      node: frame.nodes[edge.target],
      takes: frame.edges[edge.id].flow,
      fails: frame.edges[edge.id].failed / Math.max(frame.edges[edge.id].flow, VISIBLE_RATE),
    }));
  const offered = run.frames.map(({ nodes }) => nodes[config.id].offered);
  const own = {
    why: whyFull(config, run, failedAt, ending),
    fix: { kind: "grow", id: config.id } as const,
  };
  const busiest = readers.reduce<(typeof readers)[number] | null>(
    (most, reader) =>
      !most || reader.node.utilization > most.node.utilization ? reader : most,
    null,
  );
  const stopped = readers.find(({ node }) => node.down);
  const idle = readers.find(({ config, node }) => idleCopies(config, node) > 0);
  if (!busiest || (!stopped && !idle && busiest.node.utilization < NEAR_LIMIT)) {
    return own;
  }

  const waiting = run.frames
    .slice(0, failedAt)
    .findLastIndex(({ nodes }) => nodes[config.id].queue < 1);
  const filled =
    ending ??
    `The ${count(config.buffer)} messages it can keep filled up in ${seconds(Math.max(1, failedAt - waiting - 1))}.`;
  if (stopped) {
    return {
      why: `Nothing takes its messages while ${nameOf(stopped.id)} is down. ${filled}`,
      fix: { kind: "revive", id: stopped.id },
    };
  }
  if (idle) {
    const copies = idle.node.copies ?? idle.config.instances;
    return {
      why: `It gets up to ${perSecond(Math.max(...offered))}, but ${nameOf(idle.id)} only takes ${perSecond(idle.takes)}. ${partitionsText(config, copies)} ${filled}`,
      fix: { kind: "grow", id: idle.id },
    };
  }
  if (busiest.fails >= NOTICEABLE) {
    const name = nameOf(busiest.id);
    const all = busiest.fails > 0.995;
    const culprit = whatFails(busiest.id, run.graph, frame);
    const because = culprit === busiest.id ? "" : ` because of ${nameOf(culprit)}`;
    const share = all ? "Every job" : `${Math.round(busiest.fails * 100)}% of the jobs`;
    return {
      why: `${share} ${name} takes ${all ? "fails" : "fail"}${because} and ${all ? "goes" : "go"} back in the queue, to be tried again. ${filled}`,
      // No size helps when nothing it does works.
      fix: all ? null : { kind: "grow", id: busiest.id },
    };
  }
  // A bigger worker doesn't help when what it waits for is full.
  const slow = whatIsSlow(busiest.id, run.graph, frame);
  const held = slow !== busiest.id && frame.nodes[slow].utilization >= ALL_TAKEN;
  const because = held ? `, because ${nameOf(slow)} can't do more` : "";
  return {
    why: `It gets up to ${perSecond(Math.max(...offered))}, but ${nameOf(busiest.id)} only takes ${perSecond(busiest.takes)}${because}. ${filled}`,
    fix: { kind: "grow", id: held ? slow : busiest.id },
  };
}

// Some of its copies went down, and their part of the requests failed.
function whyLost(
  name: string,
  { id, unavailable }: NodeSummary,
  { up, all }: { up: number; all: number },
  { frames }: Run,
  second: number,
) {
  const lost = all - up;
  const missed = frames.findIndex(({ nodes }, i) => i >= second && nodes[id].unavailable < VISIBLE_RATE);
  const until = missed < 0 ? "" : ` until that was noticed after ${seconds(missed + 1 - second)}`;
  return [
    `${name} loses ${lost === 1 ? "a copy" : `${count(lost)} copies`} at ${clock(second)}`,
    `${count(lost)} of its ${count(all)} copies went down. Requests that went there failed${until}. That was ${count(unavailable)} of them.`,
  ];
}

function explain(
  node: NodeSummary,
  config: SimNode,
  run: Run,
  nameOf: (id: string) => string,
): Problem {
  const name = nameOf(node.id);
  const second = Math.max(1, Math.ceil(node.firstRefusedAt!));
  const cause = causeOf(run.frames[second - 1].nodes[node.id]);
  const offered = run.frames.map((frame) => frame.nodes[node.id].offered);
  const here = run.frames[second - 1].nodes[node.id];
  const left = partLeft(here);
  const say = {
    down: left ? whyLost(name, node, left, run, second) : [
      `${name} is down from ${clock(node.firstDownAt ?? second)}`,
      `You took it down for ${clock(node.downSeconds)}. ${count(node.unavailable)} requests reached it and failed.`,
    ],
    limit: [
      `${name} turns requests away at ${clock(second)}`,
      `Its rate limit lets ${perSecond(config.rateLimit)} through, and it gets up to ${perSecond(Math.max(...offered))}.`,
    ],
    timeout: [
      `Requests give up waiting for ${name} at ${clock(second)}`,
      `They wait ${formatLatency(config.timeoutMs)} at most, and the line gets longer than that.`,
    ],
    full: [
      `${name} runs out of room at ${clock(second)}`,
      isStuck(config, run.frames[second - 1].nodes[node.id])
        ? whyStuck(config, run, second, nameOf)
        : scales(config)
          ? whyNotEnough(config, run, second)
          : whyFull(config, run, second),
    ],
    // Said about the link, in `gaveUp`.
    late: ["", ""],
    behind: ["", ""],
    errors: [
      `${name} fails some requests`,
      `It is set to fail ${Math.round(config.failRate * 1000) / 10}% of requests, however busy it is.`,
    ],
  }[cause];
  const grows = cause === "full" || cause === "timeout";
  const cache = grows ? missingCache(node.id, run.graph, run.frames[second - 1]) : null;
  const because = cache
    ? {
        passing: `${nameOf(cache.id)} is down, so its requests come here too. `,
        partly: `${nameOf(cache.id)} lost a part of what it kept, so more requests come here. `,
        filling: `${nameOf(cache.id)} came back empty and is still filling, so more requests come here. `,
      }[cache.doing]
    : grows && left
      ? `Only ${left.up} of its ${left.all} copies ${left.up === 1 ? "is" : "are"} up. `
      : "";
  const kind = cause === "down" ? "revive" : grows ? "grow" : null;
  return {
    id: node.id,
    second,
    cause,
    title: say[0],
    why: because + say[1],
    fix: kind && { kind, id: node.id },
    ...(cause === "full" &&
      node.isQueue &&
      whyQueueFull(config, run, second, nameOf)),
  };
}

// Callers that stopped waiting for an answer that did come.
function gaveUp(run: Run, nameOf: (id: string) => string) {
  const { frames, graph } = run;
  return graph.edges
    .map((edge) => {
      const late = frames.map(({ edges }) => edges[edge.id].late ?? 0);
      const second = late.findIndex((value) => value >= VISIBLE_RATE) + 1;
      return { edge, second, total: late.reduce((sum, value) => sum + value, 0) };
    })
    .filter(({ second }) => second > 0)
    .map(({ edge, second, total }) => {
      const { source, target, timeoutMs } = edge;
      const worst = frames.reduce((most, frame) =>
        (frame.edges[edge.id].late ?? 0) > (most.edges[edge.id].late ?? 0) ? frame : most,
      );
      const slow = whatIsSlow(target, graph, worst);
      const busy = worst.nodes[slow].utilization >= NEAR_LIMIT;
      const because = slow === target ? "" : ` because of ${nameOf(slow)}`;
      const problem: Problem = {
        id: target,
        second,
        cause: "late",
        title: `${nameOf(source)} gives up on ${nameOf(target)} at ${clock(second)}`,
        why: `It waits ${formatLatency(timeoutMs)} at most, and ${count(total)} answers came later than that${because}. The work was done for nothing.`,
        fix: busy ? { kind: "grow", id: slow } : null,
      };
      return { edge, total, problem };
    })
    .sort((a, b) => a.problem.second - b.problem.second || b.total - a.total);
}

// When a load balancer stopped using a server, and when it came back to it.
interface Takeover {
  id: string;
  target: string;
  from: number;
  until: number | null;
  text: string;
}

function takeoversIn({ graph, frames }: Run, nameOf: (id: string) => string): Takeover[] {
  return graph.edges.flatMap((edge) => {
    const isOut = (frame: Frame) => frame.edges[edge.id].part === 0;
    const from = frames.findIndex(isOut) + 1;
    if (from === 0) return [];
    const back = frames.findIndex((frame, i) => i >= from && !isOut(frame)) + 1;
    const others = graph.edges.filter(
      ({ id, source }) => source === edge.source && frames[from - 1].edges[id].part,
    );
    const rest = others.length === 1 ? nameOf(others[0].target) : "the others";
    const { noticeS } = graph.nodes.find(({ id }) => id === edge.source)!;
    const noticed = noticeS === 0 ? "noticed at once" : `noticed after ${seconds(noticeS)}`;
    return {
      id: edge.id,
      target: edge.target,
      from,
      until: back || null,
      text: `${nameOf(edge.source)} ${noticed} and sent the rest to ${rest}.`,
    };
  });
}

const shortly: Record<Cause, (node: NodeSummary) => string> = {
  down: (node) =>
    node.downSeconds > 0 ? `Down for ${clock(node.downSeconds)}` : `Lost ${count(node.unavailable)} with a copy down`,
  limit: (node) => `Turned away ${count(node.limited)}`,
  timeout: (node) => `${count(node.timedOut)} gave up waiting`,
  full: (node) => `Lost ${count(node.refused)}`,
  late: () => "Answered too late",
  errors: (node) => `Failed ${count(node.refused)}`,
  behind: () => "Falls behind",
};

// Nothing is refused, but more comes in than goes out.
function fallsBehind(run: Run, outage: boolean, nameOf: (id: string) => string): Problem | null {
  const behind = behindIn(run, outage);
  if (!behind) return null;
  const { node, second } = behind;
  const { frames } = run;
  const ending = leftText(node, frames);
  const { why, fix } =
    node.role === "queue"
      ? whyQueueFull(node, run, frames.length, nameOf, ending)
      : {
          why: whyFull(node, run, frames.length, ending),
          fix: { kind: "grow", id: node.id } as const,
        };
  return { id: node.id, second, cause: "behind", title: `${nameOf(node.id)} falls behind from ${clock(second)}`, why, fix, covered: true };
}

// The problems that something slow leads to.
const SLOWS = new Set<Cause>(["full", "timeout", "late", "behind"]);

// Something that was slowed down on purpose, and that this one waits for.
function slowedBy({ id, second, cause }: Problem, { frames, graph }: Run) {
  if (!SLOWS.has(cause)) return null;
  const { nodes } = frames[second - 1];
  const below = new Set([id]);
  for (const at of below) {
    if (nodes[at].slow) return { id: at, times: nodes[at].slow };
    for (const { source, target, share } of graph.edges) if (source === at && share > 0) below.add(target);
  }
  return null;
}

const NOTHING: Calm = { title: "Everything keeps up", why: "Every request was answered." };

// When a cache that was down had everything again.
function refilled(config: SimNode, frames: Frame[]) {
  const last = frames.findLastIndex((frame) => cacheAt(config, frame) === "filling");
  if (last < 0) return "";
  return last === frames.length - 1 ? ", and still filling at the end" : `, full again at ${clock(last + 2)}`;
}

// Turns a finished run into what a person needs to know, worst first.
export function findingsOf(run: Run, names: Map<string, string>): Findings {
  const { summary, frames, graph } = run;
  if (!summary) return { problem: null, lasting: null, calm: NOTHING, notes: [], growth: null, answered: 1, lost: 0 };

  const configOf = new Map(graph.nodes.map((node) => [node.id, node]));
  const name = (id: string) => names.get(id) ?? id;
  const secondOf = (test: (index: number) => boolean) =>
    Math.max(0, frames.findIndex((_, i) => test(i))) + 1;
  const peakSecond = (id: string, pick: "utilization" | "queue") => {
    let best = 0;
    frames.forEach((frame, i) => {
      if (frame.nodes[id][pick] > frames[best].nodes[id][pick]) best = i;
    });
    return best + 1;
  };

  // A set error rate fails requests from the first second. It is not news, so
  // anything that broke during the run comes before it.
  const failing = summary.nodes
    .filter((node) => node.firstRefusedAt !== null)
    .map((node) => ({
      node,
      problem: explain(node, configOf.get(node.id)!, run, name),
    }))
    .sort(
      (a, b) =>
        Number(a.problem.cause === "errors") -
          Number(b.problem.cause === "errors") ||
        a.problem.second - b.problem.second,
    );
  const late = gaveUp(run, name);
  const takeovers = takeoversIn(run, name);
  const [firstFailing, ...restFailing] = failing;
  // Whichever came first led to the other.
  const lateFirst =
    late.length > 0 &&
    (!firstFailing ||
      firstFailing.problem.cause === "errors" ||
      late[0].problem.second < firstFailing.problem.second);
  const first = lateFirst ? undefined : firstFailing;
  const others = lateFirst ? failing : restFailing;
  const failed = new Set(failing.map(({ node }) => node.id));

  const notes: Note[] = others.map(({ node, problem }) => ({
    target: { kind: "node", id: node.id },
    second: problem.second,
    name: name(node.id),
    text: `${shortly[problem.cause](node)} from ${clock(problem.second)}`,
    tone: "hot",
  }));
  for (const { edge, total, problem } of late.slice(lateFirst ? 1 : 0)) {
    notes.push({
      target: { kind: "edge", id: edge.id },
      second: problem.second,
      name: `Calls to ${name(edge.target)}`,
      text: `${count(total)} answered too late from ${clock(problem.second)}`,
      tone: "hot",
    });
  }
  const warm = (id: string, second: number, text: string) =>
    notes.push({
      target: { kind: "node", id },
      second,
      name: name(id),
      text,
      tone: "warm",
    });

  const leftOver = (id: string) => {
    const { queue, served } = frames.at(-1)!.nodes[id];
    return queue >= 10 && queue >= served ? `, ${count(queue)} still at the end` : "";
  };
  // Workers without a partition are a reason that nobody sees.
  const whyWaiting = (id: string, second: number) => {
    const queue = configOf.get(id)!;
    const idle = graph.edges
      .filter(({ source, share }) => source === id && share > 0)
      .find(({ target }) => idleCopies(configOf.get(target)!, frames[second - 1].nodes[target]) > 0);
    if (!idle || !queue.partitions) return "";
    return `. ${name(idle.target)} has more copies than its ${count(queue.partitions)} partitions`;
  };
  for (const { id, target, from, until } of takeovers) {
    if (target === first?.node.id) continue;
    notes.push({
      target: { kind: "edge", id },
      second: from,
      name: `Calls to ${name(target)}`,
      text: `Went to the others from ${clock(from)}${until ? ` to ${clock(until)}` : ""}`,
      tone: "warm",
    });
  }
  for (const breaker of summary.breakers) {
    const times = breaker.trips === 1 ? "once" : `${breaker.trips} times`;
    notes.push({
      target: { kind: "edge", id: breaker.id },
      second: Math.max(1, breaker.firstOpenedAt ?? 1),
      name: `Calls to ${name(breaker.target)}`,
      text: `Breaker opened ${times}`,
      tone: "warm",
    });
  }
  for (const { id, source, target, retried } of summary.retryEdges) {
    const jobs = configOf.get(source)?.role === "queue";
    notes.push({
      target: { kind: "edge", id },
      second: secondOf((i) => frames[i].edges[id].retry >= VISIBLE_RATE),
      name: `${jobs ? "Jobs for" : "Calls to"} ${name(target)}`,
      text: jobs
        ? `${count(Math.round(retried))} failed, tried again`
        : `${count(retried)} extra from retries`,
      tone: "warm",
    });
  }
  for (const node of summary.nodes) {
    if (failed.has(node.id)) continue;
    if (node.downSeconds > 0) {
      warm(node.id, node.firstDownAt ?? 1, `${shortly.down(node)}${refilled(configOf.get(node.id)!, frames)}`);
    } else if (frames.some(({ nodes }) => nodes[node.id].slow)) {
      const from = frames.findIndex(({ nodes }) => nodes[node.id].slow);
      const until = frames.findLastIndex(({ nodes }) => nodes[node.id].slow) + 1;
      warm(node.id, from + 1, `${timesSlower(frames[from].nodes[node.id].slow!)} from ${clock(from)} to ${clock(until)}`);
    } else if (node.timedOut >= WORTH_NOTING) {
      warm(
        node.id,
        secondOf((i) => frames[i].nodes[node.id].timedOut >= VISIBLE_RATE),
        `${count(node.timedOut)} expired waiting`,
      );
    } else if (node.isQueue && node.peakQueue >= WORTH_NOTING) {
      warm(
        node.id,
        peakSecond(node.id, "queue"),
        `Up to ${count(node.peakQueue)} waiting${leftOver(node.id)}${whyWaiting(node.id, peakSecond(node.id, "queue"))}`,
      );
    } else {
      const lostAt = frames.findIndex((frame) => frame.nodes[node.id].lost) + 1;
      const left = partLeft(frames[lostAt - 1]?.nodes[node.id]);
      if (left) warm(node.id, lostAt, `${left.all - left.up} of ${left.all} copies down, and nothing failed`);
    }
  }
  const growth = growthOf(graph, frames, first?.node.id);
  for (const config of graph.nodes.filter(scales)) {
    if (config.id === growth?.id) continue;
    const copies = frames.map(({ nodes }) => nodes[config.id].copies ?? 0);
    const most = Math.max(...copies);
    if (most > config.instances) {
      warm(config.id, copies.indexOf(most) + 1, `Grew from ${count(config.instances)} to ${copiesText(most)}`);
    }
  }
  const busy = summary.nodes
    .filter(
      (node) =>
        !failed.has(node.id) &&
        !node.isQueue &&
        // Growing starts with being busy, and that is said above.
        !scales(configOf.get(node.id)!) &&
        node.peakUtilization >= NEAR_LIMIT,
    )
    .sort((a, b) => b.peakUtilization - a.peakUtilization);
  for (const node of busy) {
    warm(
      node.id,
      peakSecond(node.id, "utilization"),
      `${Math.round(node.peakUtilization * 100)}% busy at most`,
    );
  }

  // Refusals count every try, so what was lost is counted from the answers.
  const lost = Math.max(0, summary.generated - summary.succeeded) + summary.lost;
  const saved = lost < WORTH_NOTING && summary.retried >= WORTH_NOTING;
  const main = lateFirst ? late[0].problem : first?.problem;
  const takeover = main?.cause === "down" && takeovers.find(({ target }) => target === main.id);
  if (takeover) main.why += ` ${takeover.text}`;
  const covered = main && ["errors", "late"].includes(main.cause) && saved;
  const outage = frames.some(({ nodes }) => Object.values(nodes).some((now) => now.down || now.lost || now.slow));
  const behind = !main || covered ? fallsBehind(run, outage, name) : null;
  const saying = (): Problem | null => {
    if (!main || !covered) return main ?? behind;
    // How it went without a component says more than a few failed calls.
    if (behind || outage) return behind;
    if (main.cause === "late") {
      return { ...main, covered, why: `${main.why} The calls were tried again, and that saved every request.` };
    }
    return {
      ...main,
      covered,
      title: `${name(main.id)} fails some calls, but nothing is lost`,
      why: `${main.why} Those are tried again, and that saved every request.`,
    };
  };
  const found = saying();
  const breaker = found && summary.breakers.find(({ target, shortCircuited }) => target === found.id && shortCircuited >= WORTH_NOTING);
  const told = breaker
    ? { ...found, why: `${found.why} The circuit breaker held back ${count(breaker.shortCircuited)} more calls.` }
    : found;
  const slowed = told && slowedBy(told, run);
  // The cause comes first, because a narrow window cuts off the end.
  const problem: Problem | null = slowed
    ? {
        ...told,
        why: `You made ${slowed.id === told.id ? "it" : name(slowed.id)} ${timesSlower(slowed.times)}. ${told.why}`,
        fix: { kind: "revive", id: slowed.id },
      }
    : told;
  return {
    problem,
    lasting: lastingIn(run, name),
    calm: calmOf(run, name),
    notes: notes.filter(({ target, text }) => problem?.cause !== "behind" || target.id !== problem.id || !text.startsWith("Up to")),
    growth,
    answered: summary.successRate,
    lost,
  };
}
