import {
  ZERO,
  constant,
  last,
  mixture,
  sum,
  within,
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

// Calls made at the same time. All must succeed, and the caller waits for the
// last one to end, whether it worked or not.
export function together(calls: Outcome[]): Outcome {
  if (calls.length === 0) return DONE;
  return calls.reduce((one, other) => {
    const ends = [
      { weight: one.ok * (1 - other.ok), a: one.good, b: other.bad },
      { weight: (1 - one.ok) * other.ok, a: one.bad, b: other.good },
      { weight: (1 - one.ok) * (1 - other.ok), a: one.bad, b: other.bad },
    ];
    return {
      ok: one.ok * other.ok,
      good: one.ok * other.ok > 0 ? last(one.good, other.good) : ZERO,
      bad: mixture(
        ends
          .filter(({ weight }) => weight > 0)
          .map(({ weight, a, b }) => ({ weight, moments: last(a, b) })),
      ),
    };
  });
}

// A caller that waits `ms` at most. `good` and `bad` are the shares of answers and
// failures that come in time. Everything later counts as failed.
export function givingUp(
  call: Outcome,
  ms: number,
  { good, bad }: { good: number; bad: number },
): Outcome {
  if (good >= 1 && bad >= 1) return call;
  const ok = call.ok * good;
  const known = (1 - call.ok) * bad;
  return {
    ok,
    good: within(call.good, ms).moments,
    bad: mixture([
      { weight: known, moments: within(call.bad, ms).moments },
      { weight: Math.max(0, 1 - ok - known), moments: constant(ms) },
    ]),
  };
}

// A call that is tried again after each failure, with one more attempt and one
// fixed wait per entry in `delaysMs`. With a limit on retries only a part of the
// failures is `allowed` another attempt.
export function withRetries(attempt: Outcome, delaysMs: number[], allowed = 1): Outcome {
  if (delaysMs.length === 0 || attempt.ok >= 1) return attempt;

  const fail = 1 - clamp(attempt.ok);
  const good: { weight: number; moments: Moments }[] = [];
  const gaveUp: { weight: number; moments: Moments }[] = [];
  let reach = 1;
  let waited = 0;
  let failures = ZERO;
  for (let failed = 0; failed <= delaysMs.length; failed++) {
    good.push({
      weight: reach * (1 - fail),
      moments: sum(
        sum(failures, attempt.good),
        constant(waited),
      ),
    });
    reach *= fail;
    failures = sum(failures, attempt.bad);
    if (allowed < 1 && failed < delaysMs.length) {
      gaveUp.push({ weight: reach * (1 - allowed), moments: sum(failures, constant(waited)) });
      reach *= allowed;
    }
    waited += Math.max(0, delaysMs[failed] ?? 0);
  }
  gaveUp.push({ weight: reach, moments: sum(failures, constant(waited)) });
  return {
    ok: 1 - gaveUp.reduce((all, { weight }) => all + weight, 0),
    good: mixture(good),
    bad: gaveUp.length > 1 ? mixture(gaveUp) : gaveUp[0].moments,
  };
}
