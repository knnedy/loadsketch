import type { Group } from "./latency-estimate";

export type EdgeMode = "sync" | "async";

export type Fanout = "all" | "split";

export type NodeRole = "source" | "service" | "queue";

export type BreakerMode = "closed" | "open" | "half-open";

export interface SimNode {
  id: string;
  role: NodeRole;
  capacity: number;
  instances: number;
  buffer: number;
  hitRatio: number;
  fanout: Fanout;
  latencyMs: number;
  failRate: number;
  rps: number;
  timeoutMs: number;
  // The most requests one copy has in hand at the same time, also while it waits
  // for something it called. 0 means no limit.
  atOnce: number;
  // What it could finish in a second if it could hold any number. `capacity`
  // is what it really can.
  power: number;
  // Someone chose `atOnce`. Otherwise it follows the size.
  chosen: boolean;
  rateLimit: number;
  rateBurst: number;
  // With `maxInstances` above 0 the number of copies follows the load, and
  // `instances` is the least there are.
  maxInstances: number;
  targetBusy: number;
  startupS: number;
  quietS: number;
  // The others get the requests of a server that is down, once it is noticed.
  takesOver: boolean;
  noticeS: number;
  returnS: number;
  // While it is down, requests go on to what is behind it instead of failing.
  passesOn: boolean;
  // How many things a cache keeps. 0 means it comes back with all of them.
  items: number;
  // Copies of a database: one does the writing, and all of them read.
  oneWriter: boolean;
  // The part of the requests that only read. A client sets it, and for the rest it is
  // what usually gets there.
  reading: number;
  // How many copies of each reader a queue can hand messages to. 0 means any number.
  partitions: number;
  // The most of its copies that can get work, because of those partitions.
  useful: number;
}

export interface SimEdge {
  id: string;
  source: string;
  target: string;
  mode: EdgeMode;
  share: number;
  retries: number;
  // Retries it may make for each new request, lately. 0 is no limit.
  retryLimit: number;
  backoffMs: number;
  // How long the caller waits for one answer. 0 means forever.
  timeoutMs: number;
  breakerThreshold: number;
  breakerCooldownMs: number;
}

// Failed attempts waiting to re-enter their edge's target. `attempt` is the
// retry number, from 1, and `volume` is requests, not a rate.
export interface RetryEntry {
  due: number;
  attempt: number;
  volume: number;
  // How much more often than usual each thing holds for them, see again.ts.
  more?: number[];
}

// Requests that arrived in the same tick and are still waiting in a node's
// line. Only kept for nodes with a timeout, oldest first.
export interface WaitingCohort {
  tick: number;
  volume: number;
}

// One circuit breaker. `failure` is the smoothed failure share while closed,
// `until` is the first tick an open breaker may probe, and the probe fields
// accumulate over a half-open window.
export interface BreakerState {
  mode: BreakerMode;
  failure: number;
  until: number;
  probeTicks: number;
  probeAttempts: number;
  probeFailed: number;
}

// The copies of a component that adds and removes them by itself. `busy` adds up
// between two checks, and `wanted` is what recent checks asked for.
export interface Fleet {
  ready: number;
  starting: { due: number; count: number }[];
  busy: number;
  wanted: { tick: number; copies: number }[];
}

// What a load balancer thinks of one server, and for how many ticks that has been
// wrong.
export interface Check {
  out: boolean;
  ticks: number;
}

// Copies of a component that are down. `left` is how many of them its callers leave
// out, and `ticks` how long that has been wrong.
export interface Loss {
  gone: number;
  left: number;
  ticks: number;
}

export interface SimGraph {
  nodes: SimNode[];
  edges: SimEdge[];
}

export interface SimState {
  tick: number;
  queues: Record<string, number>;
  retries: Record<string, RetryEntry[]>;
  // For links with a limit: the retries still to spend, and the part of the
  // failed attempts that was tried again.
  spare: Record<string, number>;
  allowed: Record<string, number>;
  waiting: Record<string, WaitingCohort[]>;
  breakers: Record<string, BreakerState>;
  // Tokens left in each rate limiter's bucket, in requests.
  tokens: Record<string, number>;
  // Requests on their way round a loop, by edge. They arrive next tick.
  looped: Record<string, number>;
  // Messages a queue gave a reader that the reader has not started, by edge.
  handed: Record<string, number>;
  // How many messages each reader of a queue still has to get, by edge.
  behind: Record<string, number>;
  // Messages a queue holds beyond its buffer, because their jobs failed. They
  // keep their place, so new ones are turned away first.
  extra: Record<string, number>;
  fleets: Record<string, Fleet>;
  // The part of its items that each cache has, while that isn't all of them.
  filled: Record<string, number>;
  // While some of its copies are down, or nobody uses them yet.
  losses: Record<string, Loss>;
  // What part of the last requests only read, for databases with copies.
  reading: Record<string, number>;
  // By link, while there is something to notice.
  checks: Record<string, Check>;
  // Requests in hand, for components that can run out of places.
  held: Record<string, number>;
  // Measured twice a second: how long a request takes a place, in seconds, and
  // how the calls over a link go.
  holds: Record<string, number>;
  // The same without any waiting, and what came and was started a second.
  bare: Record<string, number>;
  arrived: Record<string, number>;
  started: Record<string, number>;
  calls: Record<string, CallTimes>;
}

// The share of answers and of failures that come before the caller gives up, and
// how long it takes until it knows that a call failed, in milliseconds.
export interface CallTimes {
  good: number;
  bad: number;
  failMs: number;
  // The same for each kind of request, where those are told apart.
  kinds?: { good: number; bad: number }[];
}

// `success` is the share of requests to this node that end well, with every call
// it makes. `latencyMs` is how long those take on average, in milliseconds, and
// `latencyVariance` is its variance in milliseconds squared. Together they
// are what percentile estimates are built from. `ownLatencyMs` is the mean
// delay this node adds by itself, service time and buffer wait, without the
// calls it makes. `limited` is the rate of requests this node's rate limiter
// turned away. It is part of `dropped`. `timedOut` is the rate of requests
// that gave up waiting in this node's line; they were admitted earlier, so
// they are not part of `dropped`. `down` is true while the node is killed,
// and `unavailable` is the rate of requests it refused for that reason,
// which is also part of `dropped`.
export interface NodeFrame {
  offered: number;
  admitted: number;
  served: number;
  dropped: number;
  limited: number;
  unavailable: number;
  timedOut: number;
  down: boolean;
  queue: number;
  utilization: number;
  success: number;
  latencyMs: number;
  latencyVariance: number;
  // The same requests in groups, when some are clearly faster than others.
  latencyGroups?: Group[];
  ownLatencyMs: number;
  // The part of the requests a cache answers itself, while it is down or filling.
  hits?: number;
  // Requests in hand and the most there can be, where that can run out.
  held?: number;
  places?: number;
  // Messages put back in this queue because their job failed, a second.
  returned?: number;
  // How many are up, when that changes during a run, and how many are down.
  copies?: number;
  lost?: number;
  // What it can take a second, when that isn't simply all its copies together.
  limit?: number;
  // The part that only reads, for databases with copies.
  reading?: number;
  starting?: number;
  // How many times as long each request takes, while it is slowed down.
  slow?: number;
}

// `flow` counts every attempt that reached the target, original and retry.
// `retry` is the retry part of it, or for a queue the jobs that failed and will
// be sent again. `blocked` is the rate of attempts a circuit
// breaker stopped before they reached the target. `failed` counts every
// attempt that reached the target and ended in failure anywhere downstream.
// `rejected` is the part refused by the target itself, through drops, rate
// limits, timeouts, an outage or its own failure rate, so it marks where a
// failure starts.
export interface EdgeFrame {
  flow: number;
  retry: number;
  blocked: number;
  breaker: "off" | BreakerMode;
  failed: number;
  rejected: number;
  // Answers a second that came after the caller had given up.
  late?: number;
  // The part of the requests it gets while the load balancer leaves servers out.
  // 0 is for the one that is left out.
  part?: number;
}

// `dropped` includes rate-limited requests, requests refused by a killed node
// and timeouts at services, since those fail their callers. `timedOut` is
// every timeout, including the silent ones at queues, which are also counted
// in `lost`. `throttled` is the total rate the rate limiters turned away,
// already counted in `dropped` or `lost`. `shortCircuited` is the total rate
// of attempts that circuit breakers failed fast.
export interface FrameTotals {
  generated: number;
  goodput: number;
  dropped: number;
  lost: number;
  retries: number;
  timedOut: number;
  shortCircuited: number;
  throttled: number;
}

export interface Frame {
  t: number;
  nodes: Record<string, NodeFrame>;
  edges: Record<string, EdgeFrame>;
  totals: FrameTotals;
}
