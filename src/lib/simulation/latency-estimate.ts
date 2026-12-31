// Latency is carried as a mean and a variance, in milliseconds and
// milliseconds squared. Independent steps in series add both, which is what
// makes percentiles along a path computable.
export interface Moments {
  mean: number;
  variance: number;
  // Set when requests fall into groups that take clearly different times, like
  // cache hits and misses. Shares add up to 1.
  groups?: Group[];
}

export interface Group {
  share: number;
  mean: number;
  variance: number;
}

export interface LatencyEstimate {
  p50: number;
  p95: number;
  p99: number;
}

export const ZERO: Moments = { mean: 0, variance: 0 };

// At its limit a line grows with the square root of time, so the wait depends on
// how long that lasts. This is a whole run, in seconds.
const RUN_S = 300;

// More groups cost time and stop making the percentiles any better.
const MOST_GROUPS = 4;
// Groups closer than this are one.
const SAME = 1e-3;

const LARGE_SHAPE = 500;
const MIN_SHAPE = 0.01;
const DETERMINISTIC = 1e-9;
const WIDE = 1.05;
const SERIES_LIMIT = 500;
const FRACTION_LIMIT = 500;
const EPSILON = 1e-12;
const TINY = 1e-300;
const BISECTION_STEPS = 60;

const LANCZOS = [
  76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
  0.1208650973866179e-2, -0.5395239384953e-5,
];

export function constant(value: number): Moments {
  return { mean: Math.max(0, value), variance: 0 };
}

// The time in an M/M/1 queue is exponentially distributed, so its standard
// deviation equals its mean.
export function exponential(mean: number): Moments {
  const m = Math.max(0, mean);
  return { mean: m, variance: m * m };
}

// How long a request waits for a free worker, short of overload. Workers are
// capacity x latency (Little's law), and Sakasegawa's formula gives the wait.
export function waitForWorker(load: {
  capacity: number;
  latencyMs: number;
  utilization: number;
  maxWaitMs: number;
}): Moments {
  const { capacity, latencyMs, maxWaitMs } = load;
  if (!Number.isFinite(capacity) || !(capacity > 0)) return ZERO;

  const workers = Math.max(1, Math.round((capacity * latencyMs) / 1000));
  const busy = Math.min(1, Math.max(0, load.utilization));
  // The shorter one decides: the wait in the long run, or what a line reaches on
  // average in a run. Past the limit the line itself grows, and this is what is on top.
  const inRun = (4000 / 3) * Math.sqrt(RUN_S / (Math.PI * capacity));
  const inTheEnd = 1000 / (capacity * Math.abs(1 - Math.max(0, load.utilization)));
  const wait = Math.min(inTheEnd, inRun);
  const chance = busy ** (Math.sqrt(2 * (workers + 1)) - 1);
  // Not two groups: with the work itself, waiting or not blends into one curve.
  const line = upTo(wait, maxWaitMs);
  // A line that long changes slowly, so within one run the waits differ less.
  const slow = Math.max(0, line.mean / inRun - 0.1);
  const { mean, variance } = thin({ mean: line.mean, variance: line.variance * (1 - (2 / 3) * slow) }, chance);
  return { mean, variance };
}

// An exponential wait that can't be longer than `most`, because the line is full
// or people give up. Far beyond it, every wait up to there is as likely.
function upTo(wait: number, most: number): Moments {
  if (!(most > 0)) return ZERO;
  const x = most / wait;
  if (x > 50) return exponential(wait);
  if (x < 1e-3) return { mean: most / 2, variance: most ** 2 / 12 };
  const rest = Math.expm1(x);
  return {
    mean: wait - most / rest,
    variance: Math.max(0, wait ** 2 - (most / rest) ** 2 * (rest + 1)),
  };
}

// Two independent steps one after the other.
export function sum(a: Moments, b: Moments): Moments {
  const mean = a.mean + b.mean;
  const variance = a.variance + b.variance;
  if (!a.groups && !b.groups) return { mean, variance };
  if (!a.groups || !b.groups) {
    const one = a.groups ? b : a;
    const groups = (a.groups ?? b.groups)!.map((group) => ({
      share: group.share,
      mean: group.mean + one.mean,
      variance: group.variance + one.variance,
    }));
    return { mean, variance, groups };
  }
  return grouped(
    mean,
    variance,
    groupsOf(a).flatMap((x) =>
      groupsOf(b).map((y) => ({
        share: x.share * y.share,
        mean: x.mean + y.mean,
        variance: x.variance + y.variance,
      })),
    ),
  );
}

const groupsOf = ({ mean, variance, groups }: Moments): Group[] =>
  groups ?? [{ share: 1, mean, variance }];

// How much is lost by treating two groups as one: how far apart they are, and
// how many requests are in the smaller one.
function costOf(a: Group, b: Group): number {
  const apart = (a.mean - b.mean) ** 2;
  if (!(apart > 0)) return 0;
  const size = (a.mean + b.mean) ** 2 + a.variance + b.variance;
  return Math.sqrt(Math.min(a.share, b.share)) * (apart / size);
}

// Keeps the mean and the variance of the two together.
function join(a: Group, b: Group): Group {
  const share = a.share + b.share;
  const mean = (a.share * a.mean + b.share * b.mean) / share;
  const second =
    (a.share * (a.variance + a.mean ** 2) + b.share * (b.variance + b.mean ** 2)) / share;
  return { share, mean, variance: Math.max(0, second - mean ** 2) };
}

// Joins the neighbours that differ least until few enough are left.
function grouped(mean: number, variance: number, all: Group[]): Moments {
  // This runs more than anything else, so it moves things along by hand.
  const groups: Group[] = [];
  for (const group of all) {
    if (!(group.share > EPSILON)) continue;
    let i = groups.length;
    groups.push(group);
    for (; i > 0 && groups[i - 1].mean > group.mean; i--) groups[i] = groups[i - 1];
    groups[i] = group;
  }
  let size = groups.length;
  const costs: number[] = [];
  for (let i = 1; i < size; i++) costs.push(costOf(groups[i - 1], groups[i]));
  while (size > 1) {
    let least = 0;
    for (let i = 1; i < size - 1; i++) if (costs[i] < costs[least]) least = i;
    if (size <= MOST_GROUPS && costs[least] > SAME) break;
    groups[least] = join(groups[least], groups[least + 1]);
    size--;
    for (let i = least + 1; i < size; i++) groups[i] = groups[i + 1];
    for (let i = least; i < size - 1; i++) costs[i] = costs[i + 1];
    if (least > 0) costs[least - 1] = costOf(groups[least - 1], groups[least]);
    if (least < size - 1) costs[least] = costOf(groups[least], groups[least + 1]);
  }
  groups.length = size;
  return size > 1 ? { mean, variance, groups } : { mean, variance };
}

// A fixed time and then an exponential one, with the same mean and variance.
// Exact for both on their own, and the last of two such steps is a formula.
function lastOf(x: Group, y: Group): Group {
  const share = x.share * y.share;
  const [first, second] = [x, y]
    .map(({ mean, variance }) => {
      const spread = Math.sqrt(variance);
      return { from: mean - spread, spread };
    })
    .sort((a, b) => a.from - b.from);
  const gap = second.from - first.from;
  const p = first.spread;
  const q = second.spread;
  // How often the first is still going when the second can end at all.
  const still = p > 0 ? Math.exp(-gap / p) : 0;
  const both = p + q > 0 ? (p * q) / (p + q) : 0;
  const past = still * p + q - still * both;
  const square = 2 * (still * p * p + q * q - still * both * both);
  return { share, mean: second.from + past, variance: Math.max(0, square - past * past) };
}

// Two independent steps at the same time, until the last one is done.
export function last(a: Moments, b: Moments): Moments {
  if (!(a.mean > 0)) return b;
  if (!(b.mean > 0)) return a;
  const all = groupsOf(a).flatMap((x) => groupsOf(b).map((y) => lastOf(x, y)));
  if (all.length === 1) return { mean: all[0].mean, variance: all[0].variance };
  return mixture(
    all.map(({ share, mean, variance }) => ({ weight: share, moments: { mean, variance } })),
  );
}

// With the given probability the latency is `moments`, and otherwise it is 0:
// a cache hit that never reaches the next hop, for example.
export function thin(moments: Moments, probability: number): Moments {
  const p = Math.min(1, Math.max(0, probability));
  return mixture([
    { weight: p, moments },
    { weight: 1 - p, moments: ZERO },
  ]);
}

// A request that takes one of several paths, picked by weight.
export function mixture(
  parts: { weight: number; moments: Moments }[],
): Moments {
  const taken = parts.filter(({ weight }) => weight > 0);
  if (taken.length === 0) return ZERO;
  if (taken.length === 1) return taken[0].moments;
  if (taken.every(({ moments }) => moments.mean <= 0)) return ZERO;
  const total = taken.reduce((sum, { weight }) => sum + weight, 0);

  let mean = 0;
  let second = 0;
  const groups: Group[] = [];
  for (const { weight, moments } of taken) {
    const share = weight / total;
    mean += share * moments.mean;
    second += share * (moments.variance + moments.mean ** 2);
    for (const group of groupsOf(moments)) {
      groups.push({ share: share * group.share, mean: group.mean, variance: group.variance });
    }
  }
  return grouped(mean, Math.max(0, second - mean ** 2), groups);
}

function logGamma(x: number): number {
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let series = 1.000000000190015;
  for (const coefficient of LANCZOS) {
    y += 1;
    series += coefficient / y;
  }
  return -tmp + Math.log((2.5066282746310005 * series) / x);
}

// Regularised lower incomplete gamma by its series, for x below shape + 1.
function gammaSeries(shape: number, x: number): number {
  let ap = shape;
  let term = 1 / shape;
  let total = term;
  for (let n = 0; n < SERIES_LIMIT; n++) {
    ap += 1;
    term *= x / ap;
    total += term;
    if (Math.abs(term) < Math.abs(total) * EPSILON) break;
  }
  return total * Math.exp(-x + shape * Math.log(x) - logGamma(shape));
}

// The upper incomplete gamma by a continued fraction, for larger x.
function gammaFraction(shape: number, x: number): number {
  let b = x + 1 - shape;
  let c = 1 / TINY;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= FRACTION_LIMIT; i++) {
    const an = -i * (i - shape);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < TINY) d = TINY;
    c = b + an / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < EPSILON) break;
  }
  return Math.exp(-x + shape * Math.log(x) - logGamma(shape)) * h;
}

function gammaP(shape: number, x: number): number {
  if (x <= 0) return 0;
  return x < shape + 1 ? gammaSeries(shape, x) : 1 - gammaFraction(shape, x);
}

// Abramowitz and Stegun 26.2.23, accurate to about 5e-4. Only used for very
// large shapes, where the gamma is nearly normal.
function normalQuantile(p: number): number {
  if (p === 0.5) return 0;
  const tail = Math.min(p, 1 - p);
  const t = Math.sqrt(-2 * Math.log(tail));
  const z =
    t -
    (2.515517 + 0.802853 * t + 0.010328 * t * t) /
      (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t);
  return p < 0.5 ? -z : z;
}

// The point below which a gamma variable with unit scale falls with
// probability p.
export function gammaQuantile(shape: number, p: number): number {
  if (!(p > 0)) return 0;
  if (p >= 1) return Infinity;

  if (shape > LARGE_SHAPE) {
    const c = 1 / (9 * shape);
    const base = 1 - c + normalQuantile(p) * Math.sqrt(c);
    return shape * Math.max(0, base) ** 3;
  }

  let high = Math.max(1, shape);
  for (let i = 0; i < 80 && gammaP(shape, high) < p; i++) high *= 2;

  let low = 0;
  for (let i = 0; i < BISECTION_STEPS; i++) {
    const middle = (low + high) / 2;
    if (gammaP(shape, middle) < p) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

// How often a normal variable is below z.
const normalP = (z: number) => (1 + Math.sign(z) * gammaP(0.5, (z * z) / 2)) / 2;

// A gamma distribution is fitted to the mean and variance, which is exact for
// a single exponential and for equal exponentials in series.
export function quantile(moments: Moments, p: number): number {
  const { mean, variance, groups } = moments;
  if (!(mean > 0)) return 0;
  if (groups) return groupedQuantile(groups, p);
  if (!(variance > mean * mean * DETERMINISTIC)) return mean;

  const spread = variance / (mean * mean);
  const shape = Math.max(MIN_SHAPE, 1 / spread);
  const gamma = (variance / mean) * gammaQuantile(shape, p);
  if (spread < WIDE) return gamma;

  // A rare slow path makes a gamma crowd towards zero. A lognormal with the same
  // moments keeps the usual case realistic.
  const deviation = Math.sqrt(Math.log(1 + spread));
  const usual = mean / Math.sqrt(1 + spread);
  return Math.max(gamma, usual * Math.exp(normalQuantile(p) * deviation));
}

// The share of a group that is done within `ms`, by the same two curves.
function doneWithin({ mean, variance }: Group, ms: number): number {
  if (!(variance > mean * mean * DETERMINISTIC)) return ms >= mean ? 1 : 0;
  const spread = variance / (mean * mean);
  const gamma = gammaP(Math.max(MIN_SHAPE, 1 / spread), (ms * mean) / variance);
  if (spread < WIDE) return gamma;
  const usual = mean / Math.sqrt(1 + spread);
  return Math.min(gamma, normalP(Math.log(ms / usual) / Math.sqrt(Math.log(1 + spread))));
}

// Beyond this many deviations over the mean, nothing is left.
const FAR = 15;

// The share that is done within `ms`, and how long those take.
export function within(moments: Moments, ms: number): { share: number; moments: Moments } {
  const all = groupsOf(moments);
  if (all.every(({ mean, variance }) => mean + FAR * Math.sqrt(variance) <= ms)) {
    return { share: 1, moments };
  }
  const parts = all.map((group) => {
    const { mean, variance } = group;
    if (!(variance > mean * mean * DETERMINISTIC)) {
      return { weight: mean <= ms ? group.share : 0, moments: { mean, variance } };
    }
    const shape = (mean * mean) / variance;
    const x = (ms * mean) / variance;
    const done = gammaP(shape, x);
    if (!(done > EPSILON)) return { weight: 0, moments: ZERO };
    const first = (mean * gammaP(shape + 1, x)) / done;
    const second = ((variance + mean * mean) * gammaP(shape + 2, x)) / done;
    return {
      weight: group.share * done,
      moments: { mean: first, variance: Math.max(0, second - first * first) },
    };
  });
  return {
    share: Math.min(1, parts.reduce((sum, { weight }) => sum + weight, 0)),
    moments: mixture(parts),
  };
}

// The answer lies between the fastest and the slowest group's own.
function groupedQuantile(groups: Group[], p: number): number {
  const each = groups.map(({ mean, variance }) => quantile({ mean, variance }, p));
  let low = Math.min(...each);
  let high = Math.max(...each);
  for (let i = 0; i < BISECTION_STEPS && high - low > high * 1e-6; i++) {
    const middle = (low + high) / 2;
    const done = groups.reduce((sum, group) => sum + group.share * doneWithin(group, middle), 0);
    if (done < p) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

export function estimateLatency(moments: Moments): LatencyEstimate {
  return {
    p50: quantile(moments, 0.5),
    p95: quantile(moments, 0.95),
    p99: quantile(moments, 0.99),
  };
}
