import {
  ZERO,
  constant,
  mixture,
  repeat,
  sum,
  type Moments,
} from "./latency-estimate";

// How a request ends: how often it succeeds, and how long it takes when it does
// and when it doesn't. A refusal is instant, so the two can be far apart.
export interface Outcome {
  ok: number;
  good: Moments;
  bad: Moments;
}

export const DONE: Outcome = { ok: 1, good: ZERO, bad: ZERO };
export const REFUSED: Outcome = { ok: 0, good: ZERO, bad: ZERO };

const clamp = (share: number) =>
  Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0;

// How long it takes, however it ends.
export function latencyOf({ ok, good, bad }: Outcome): Moments {
  if (ok >= 1) return good;
  if (ok <= 0) return bad;
  return mixture([
    { weight: ok, moments: good },
    { weight: 1 - ok, moments: bad },
  ]);
}

// One of several things happens, picked by weight. Weights add up to 1.
export function oneOf(parts: { weight: number; outcome: Outcome }[]): Outcome {
  const good = parts.map(({ weight, outcome }) => ({
    weight: weight * outcome.ok,
    moments: outcome.good,
  }));
  const bad = parts.map(({ weight, outcome }) => ({
    weight: weight * (1 - outcome.ok),
    moments: outcome.bad,
  }));
  return {
    ok: clamp(good.reduce((total, part) => total + part.weight, 0)),
    good: mixture(good),
    bad: mixture(bad),
  };
}

// The same delay in front of whatever follows.
export const after = (delay: Moments, next: Outcome): Outcome => ({
  ok: next.ok,
  good: sum(delay, next.good),
  bad: sum(delay, next.bad),
});

const slowest = (all: Moments[]) =>
  all.reduce((most, next) => (next.mean > most.mean ? next : most), ZERO);

// Calls made at the same time. All must succeed, and the caller waits for the
// slowest, judged by its mean.
export function together(calls: Outcome[]): Outcome {
  if (calls.length === 0) return DONE;
  if (calls.length === 1) return calls[0];
  // Next to one call, the slowest of the others is the slowest of all, except
  // for the slowest itself. So two are enough, however many calls there are.
  const all = calls.map(latencyOf);
  const first = all.indexOf(slowest(all));
  const second = slowest(all.filter((_, i) => i !== first));
  return {
    ok: calls.reduce((all, call) => all * call.ok, 1),
    good: slowest(calls.map((call) => call.good)),
    bad: mixture(
      calls.map((call, i) => ({
        weight: 1 - call.ok,
        moments: slowest([call.bad, i === first || first < 0 ? second : all[first]]),
      })),
    ),
  };
}

// A call that is tried again after each failure, with one more attempt and one
// fixed wait per entry in `delaysMs`.
export function withRetries(attempt: Outcome, delaysMs: number[]): Outcome {
  if (delaysMs.length === 0) return attempt;

  const fail = 1 - clamp(attempt.ok);
  const good: { weight: number; moments: Moments }[] = [];
  let reach = 1;
  let waited = 0;
  for (let failed = 0; failed <= delaysMs.length; failed++) {
    good.push({
      weight: reach * (1 - fail),
      moments: sum(
        sum(repeat(attempt.bad, failed), attempt.good),
        constant(waited),
      ),
    });
    reach *= fail;
    waited += Math.max(0, delaysMs[failed] ?? 0);
  }
  return {
    ok: 1 - reach,
    good: mixture(good),
    bad: sum(repeat(attempt.bad, delaysMs.length + 1), constant(waited)),
  };
}
