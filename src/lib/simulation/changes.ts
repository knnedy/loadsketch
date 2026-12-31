import { mostCopies, scales } from "./autoscale";
import { profileLabel, type LoadProfile } from "./load-profile";
import { clock } from "./recording";
import { takesOver } from "./health";
import type { Outage } from "./run-settings";
import { timesSlower } from "./slow";
import type { SimEdge, SimGraph, SimNode } from "./types";

// Everything that decides how a run turns out.
export interface Tested {
  graph: SimGraph;
  names: Map<string, string>;
  load: LoadProfile;
  outages: Outage[];
}

export interface Change {
  // What changed: a component, a link or the traffic.
  subject: string;
  text: string;
  // Traffic and outages test a design. Everything else is the design.
  kind: "test" | "design";
}

const number = (value: number) =>
  Number.isFinite(value) ? value.toLocaleString("en", { maximumFractionDigits: 3 }) : "no limit";
const rate = (value: number) => (Number.isFinite(value) ? `${number(value)}/s` : "no limit");
const share = (value: number) => `${number(value * 100)}%`;
const time = (value: number) => `${number(value)} ms`;
const seconds = (value: number) => `${number(value)} s`;
const or = (none: string, show: (value: number) => string) => (value: number) =>
  value === 0 ? none : show(value);

type Row<T> = {
  name: string;
  of: (item: T) => string;
  matters?: (item: T) => boolean;
  // It only changed because something else did.
  follows?: (before: T, now: T) => boolean;
};

// The same words as in the settings.
const parts: Row<SimNode>[] = [
  { name: "sends", of: (n) => rate(n.rps), matters: (n) => n.role === "source" },
  { name: "can pass on", of: (n) => rate(n.capacity), matters: (n) => n.role === "queue" },
  { name: "can handle", of: (n) => rate(n.power), matters: (n) => n.role === "service" && Number.isFinite(n.power) },
  { name: "copies", of: (n) => (scales(n) ? `${number(n.instances)} to ${number(mostCopies(n))}` : number(n.instances)) },
  { name: "partitions", of: (n) => number(n.partitions), matters: (n) => n.partitions > 0 },
  { name: "only reads", of: (n) => share(n.reading), matters: (n) => n.role === "source" },
  { name: "keeps copies busy", of: (n) => share(n.targetBusy), matters: scales },
  { name: "new copy ready after", of: (n) => seconds(n.startupS), matters: scales },
  { name: "removes extras after", of: (n) => seconds(n.quietS), matters: scales },
  { name: "answers itself", of: (n) => share(n.hitRatio) },
  { name: "requests while it is down", of: (n) => (n.passesOn ? "go on" : "fail"), matters: (n) => n.hitRatio > 0 },
  { name: "items to fill it with", of: (n) => or("none", number)(n.items), matters: (n) => n.hitRatio > 0 },
  { name: "can keep waiting", of: (n) => or("none", number)(n.buffer) },
  { name: "waits in line at most", of: (n) => or("no limit", time)(n.timeoutMs) },
  { name: "holds at once", of: (n) => or("no limit", number)(n.atOnce), follows: (a, b) => !a.chosen && !b.chosen },
  { name: "rate limit", of: (n) => or("off", rate)(n.rateLimit) },
  { name: "burst", of: (n) => or("auto", number)(n.rateBurst), matters: (n) => n.rateLimit > 0 },
  { name: "time per request", of: (n) => time(n.latencyMs) },
  { name: "fails anyway", of: (n) => share(n.failRate) },
  { name: "sends each request to", of: (n) => (n.fanout === "all" ? "every link" : "one of them") },
  { name: "requests of a server that is down", of: (n) => (n.takesOver ? "go to the others" : "fail"), matters: (n) => n.fanout === "split" },
  { name: "notices after", of: (n) => seconds(n.noticeS), matters: takesOver },
  { name: "uses it again after", of: (n) => seconds(n.returnS), matters: takesOver },
];

const waits = (edge: SimEdge) => edge.mode === "sync";
const links: Row<SimEdge>[] = [
  { name: "after sending", of: (e) => (waits(e) ? "waits" : "moves on") },
  { name: "used by", of: (e) => share(e.share) },
  { name: "gives up after", of: (e) => or("never", time)(e.timeoutMs), matters: waits },
  { name: "tries again", of: (e) => or("never", (n) => `${n}×`)(e.retries), matters: waits },
  { name: "extra from retries", of: (e) => or("no limit", (n) => `at most ${share(n)}`)(e.retryLimit), matters: (e) => waits(e) && e.retries > 0 },
  { name: "waits before retrying", of: (e) => time(e.backoffMs), matters: (e) => waits(e) && e.retries > 0 },
  { name: "circuit breaker", of: (e) => or("off", share)(e.breakerThreshold), matters: waits },
  { name: "tests again after", of: (e) => time(e.breakerCooldownMs), matters: (e) => waits(e) && e.breakerThreshold > 0 },
];

// A setting counts only when it does something on both sides.
const differences = <T>(rows: Row<T>[], before: T, now: T) =>
  rows
    .filter(({ matters }) => !matters || (matters(before) && matters(now)))
    .filter(({ follows }) => !follows?.(before, now))
    .map(({ name, of }) => ({ name, from: of(before), to: of(now) }))
    .filter(({ from, to }) => from !== to)
    .map(({ name, from, to }) => `${name} ${from} → ${to}`);

function timing(load: LoadProfile) {
  if (load.kind === "constant") return "";
  const start = `at ${clock(load.startS)}`;
  return "durationS" in load ? `${start} for ${number(load.durationS)} s` : start;
}

function trafficChange(before: LoadProfile, now: LoadProfile): Change[] {
  const labels = [before, now].map(profileLabel);
  const times = [before, now].map(timing);
  if (labels[0] !== labels[1]) return [{ kind: "test", subject: "Traffic", text: labels.join(" → ") }];
  if (times[0] !== times[1]) {
    return [{ kind: "test", subject: "Traffic", text: `${labels[1]} ${times.join(" → ")}` }];
  }
  return [];
}

const stateOf = ({ copies, slow }: Outage) =>
  slow ? timesSlower(slow) : copies ? `${copies === 1 ? "1 copy" : `${copies} copies`} down` : "down";
const broken = (outage?: Outage) =>
  outage ? `${stateOf(outage)} ${clock(outage.from)} to ${clock(outage.until)}` : "";

// What makes the second run different from the first. The traffic and outages
// come first, because they can make a design look better than it is.
export function changesBetween(before: Tested, now: Tested): Change[] {
  const changes = trafficChange(before.load, now.load);
  const old = new Map(before.graph.nodes.map((node) => [node.id, node]));
  const current = new Map(now.graph.nodes.map((node) => [node.id, node]));
  const nameOf = (id: string) => now.names.get(id) ?? before.names.get(id) ?? "Component";

  for (const id of current.keys()) {
    if (!old.has(id)) continue;
    const [was, is] = [before, now].map(({ outages }) => outages.find((o) => o.id === id));
    const [from, to] = [broken(was), broken(is)];
    if (from === to) continue;
    const back = was?.slow ? "at full speed again" : "brought back";
    const text = !is ? back : was ? `${from} → ${to}` : is.copies || is.slow ? to : `taken ${to}`;
    changes.push({ kind: "test", subject: nameOf(id), text });
  }

  for (const [id, node] of current) {
    const was = old.get(id);
    if (!was) changes.push({ kind: "design", subject: nameOf(id), text: "added" });
    else for (const text of differences(parts, was, node)) changes.push({ kind: "design", subject: nameOf(id), text });
  }
  for (const id of old.keys()) {
    if (!current.has(id)) changes.push({ kind: "design", subject: nameOf(id), text: "removed" });
  }

  // A link that was drawn again between the same two is the same link.
  const left = [...before.graph.edges];
  const take = (match: (edge: SimEdge) => boolean) => {
    const at = left.findIndex(match);
    return at < 0 ? undefined : left.splice(at, 1)[0];
  };
  const linkOf = ({ source, target }: SimEdge) => `${nameOf(source)} to ${nameOf(target)}`;
  // Links of a component that came or went say nothing new.
  const known = ({ source, target }: SimEdge) =>
    [source, target].every((id) => old.has(id) && current.has(id));
  const same = now.graph.edges.map((edge) => take(({ id }) => id === edge.id));
  now.graph.edges.forEach((edge, i) => {
    const was =
      same[i] ?? take(({ source, target }) => source === edge.source && target === edge.target);
    if (was) {
      const queue = current.get(edge.source)?.role === "queue";
      const rows = queue ? links.filter(({ name }) => name === "used by") : links;
      for (const text of differences(rows, was, edge)) changes.push({ kind: "design", subject: linkOf(edge), text });
    } else if (known(edge)) changes.push({ kind: "design", subject: linkOf(edge), text: "linked" });
  });
  for (const edge of left) {
    if (known(edge)) changes.push({ kind: "design", subject: linkOf(edge), text: "link removed" });
  }
  return changes;
}

// True when one list only tests the design and the other changes it.
export const differInKind = (a: Change[], b: Change[]) =>
  [a, b].every((list) => list.length > 0) &&
  new Set([...a, ...b].map(({ kind }) => kind)).size > 1 &&
  [a, b].every((list) => new Set(list.map(({ kind }) => kind)).size === 1);
