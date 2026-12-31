import { describe, expect, it } from "vitest";
import {
  ZERO,
  constant,
  estimateLatency,
  exponential,
  gammaQuantile,
  last,
  mixture,
  quantile,
  sum,
  thin,
  waitForWorker,
} from "./latency-estimate";

describe("moments", () => {
  it("makes an exponential's deviation equal its mean", () => {
    expect(exponential(10)).toEqual({ mean: 10, variance: 100 });
    expect(exponential(-5)).toEqual({ mean: 0, variance: 0 });
  });

  it("makes a constant free of variance", () => {
    expect(constant(10)).toEqual({ mean: 10, variance: 0 });
    expect(constant(-1)).toEqual({ mean: 0, variance: 0 });
  });

  it("adds independent steps in series", () => {
    expect(sum({ mean: 1, variance: 1 }, { mean: 2, variance: 4 })).toEqual({
      mean: 3,
      variance: 5,
    });
  });

  it("thins a latency by the chance it happens at all", () => {
    const half = thin(exponential(10), 0.5);

    expect(half.mean).toBeCloseTo(5, 12);
    expect(half.variance).toBeCloseTo(75, 12);
    expect(thin(exponential(10), 1)).toEqual(exponential(10));
    expect(thin(exponential(10), 0)).toEqual({ mean: 0, variance: 0 });
  });

  it("clamps the thinning probability", () => {
    expect(thin(exponential(10), 3)).toEqual(exponential(10));
    expect(thin(exponential(10), -1)).toEqual({ mean: 0, variance: 0 });
  });

  it("mixes paths by weight", () => {
    const even = mixture([
      { weight: 1, moments: constant(10) },
      { weight: 1, moments: constant(20) },
    ]);
    expect(even.mean).toBeCloseTo(15, 12);
    expect(even.variance).toBeCloseTo(25, 12);

    const skewed = mixture([
      { weight: 3, moments: constant(10) },
      { weight: 1, moments: constant(20) },
    ]);
    expect(skewed.mean).toBeCloseTo(12.5, 12);
    expect(skewed.variance).toBeCloseTo(18.75, 12);
  });

  it("keeps the variance of identical paths at zero", () => {
    const same = mixture([
      { weight: 1, moments: constant(10) },
      { weight: 2, moments: constant(10) },
      { weight: 1, moments: constant(10) },
    ]);

    expect(same.mean).toBeCloseTo(10, 12);
    expect(same.variance).toBeCloseTo(0, 9);
    expect(same.variance).toBeGreaterThanOrEqual(0);
  });

  it("mixes nothing into nothing", () => {
    expect(mixture([])).toEqual(ZERO);
    expect(mixture([{ weight: 0, moments: constant(10) }])).toEqual(ZERO);
  });
});

describe("gammaQuantile", () => {
  const cases: [number, number, number, number][] = [
    [1, 0.693147, 2.995732, 4.60517],
    [2, 1.678347, 4.743865, 6.638352],
    [5, 4.670909, 9.153519, 11.604625],
    [0.5, 0.227468, 1.920729, 3.317448],
  ];

  it.each(cases)(
    "matches the published values for a shape of %s",
    (shape, p50, p95, p99) => {
      expect(gammaQuantile(shape, 0.5)).toBeCloseTo(p50, 3);
      expect(gammaQuantile(shape, 0.95)).toBeCloseTo(p95, 3);
      expect(gammaQuantile(shape, 0.99)).toBeCloseTo(p99, 3);
    },
  );

  it("handles the ends of the range", () => {
    expect(gammaQuantile(2, 0)).toBe(0);
    expect(gammaQuantile(2, -1)).toBe(0);
    expect(gammaQuantile(2, 1)).toBe(Infinity);
  });

  it("rises with the probability", () => {
    expect(gammaQuantile(3, 0.5)).toBeLessThan(gammaQuantile(3, 0.95));
    expect(gammaQuantile(3, 0.95)).toBeLessThan(gammaQuantile(3, 0.99));
  });

  it("is close to normal for a large shape", () => {
    const value = gammaQuantile(600, 0.95);

    expect(Math.abs(value - 640.85) / 640.85).toBeLessThan(0.003);
  });

  it("joins up across the switch to the large-shape approximation", () => {
    for (const p of [0.5, 0.95, 0.99]) {
      const below = gammaQuantile(500, p);
      const above = gammaQuantile(500.001, p);

      expect(Math.abs(above / below - 1)).toBeLessThan(1e-3);
    }
  });
});

describe("quantile", () => {
  it("is zero with no latency", () => {
    expect(quantile(ZERO, 0.99)).toBe(0);
  });

  it("returns the value itself when there is no variance", () => {
    expect(quantile(constant(50), 0.5)).toBe(50);
    expect(quantile(constant(50), 0.99)).toBe(50);
  });

  it("scales linearly with the unit of time", () => {
    const small = estimateLatency(exponential(100));
    const large = estimateLatency(exponential(200));

    expect(large.p50).toBeCloseTo(small.p50 * 2, 6);
    expect(large.p95).toBeCloseTo(small.p95 * 2, 6);
    expect(large.p99).toBeCloseTo(small.p99 * 2, 6);
  });
});

describe("estimateLatency", () => {
  it("gives the exponential percentiles for a single node", () => {
    const estimate = estimateLatency(exponential(100));

    expect(estimate.p50).toBeCloseTo(69.3147, 2);
    expect(estimate.p95).toBeCloseTo(299.5732, 2);
    expect(estimate.p99).toBeCloseTo(460.517, 2);
  });

  it("gives the Erlang percentiles for two equal nodes in series", () => {
    const estimate = estimateLatency(sum(exponential(100), exponential(100)));

    expect(estimate.p50).toBeCloseTo(167.8347, 2);
    expect(estimate.p95).toBeCloseTo(474.3865, 2);
    expect(estimate.p99).toBeCloseTo(663.8352, 2);
  });

  it("orders the percentiles", () => {
    const estimate = estimateLatency(
      sum(exponential(20), thin(exponential(80), 0.4)),
    );

    expect(estimate.p50).toBeLessThan(estimate.p95);
    expect(estimate.p95).toBeLessThan(estimate.p99);
  });

  it("puts more latency in the tail when the variance is higher", () => {
    const steady = estimateLatency({ mean: 100, variance: 2500 });
    const bursty = estimateLatency({ mean: 100, variance: 40_000 });

    expect(bursty.p99).toBeGreaterThan(steady.p99);
    expect(bursty.p50).toBeLessThan(steady.p50);
  });

  it("shows a fast path and a slow path as a long tail", () => {
    const estimate = estimateLatency(
      sum(constant(1), thin(exponential(100), 0.2)),
    );

    expect(estimate.p50).toBeLessThan(estimate.p99 / 10);
  });
});

describe("a slow call that only some requests make", () => {
  it("leaves the typical time near the usual path", () => {
    // 25 ms for everyone and 500 ms more for one in ten. The reference
    // simulator measured 24, 374 and 1208 ms.
    const usual = exponential(25);
    const { p50, p95, p99 } = estimateLatency(
      sum(usual, thin(exponential(500), 0.1)),
    );
    expect(p50).toBeGreaterThan(15);
    expect(p50).toBeLessThan(35);
    expect(p95).toBeGreaterThan(300);
    expect(p99).toBeGreaterThan(p95);
  });
});

describe("waitForWorker", () => {
  const load = {
    capacity: 100,
    latencyMs: 10,
    utilization: 0.8,
    maxWaitMs: Infinity,
  };

  it("with one worker, makes service plus wait the M/M/1 exponential", () => {
    const total = sum(exponential(10), waitForWorker(load));
    expect(total.mean).toBeCloseTo(50, 6);
    expect(total.variance).toBeCloseTo(2500, 6);
  });

  it("with ten workers, is close to Erlang's exact wait", () => {
    let blocked = 1;
    for (let k = 1; k <= 10; k++) blocked = (8 * blocked) / (k + 8 * blocked);
    const waits = blocked / (1 - 0.8 * (1 - blocked));
    const exact = (waits * 1000) / (100 - 80);

    const wait = waitForWorker({ ...load, latencyMs: 100 });
    expect(Math.abs(wait.mean - exact) / exact).toBeLessThan(0.1);
  });

  it("adds nothing when idle, unlimited or without a buffer", () => {
    expect(waitForWorker({ ...load, utilization: 0 }).mean).toBe(0);
    expect(waitForWorker({ ...load, capacity: Infinity }).mean).toBe(0);
    expect(waitForWorker({ ...load, maxWaitMs: 0 }).mean).toBe(0);
  });

  it("never falls as load rises, up to what a line reaches in a run", () => {
    let last = 0;
    for (let percent = 0; percent <= 100; percent++) {
      const { mean } = waitForWorker({ ...load, utilization: percent / 100 });
      expect(mean).toBeGreaterThanOrEqual(last);
      last = mean;
    }
    expect(last).toBeCloseTo((4000 / 3) * Math.sqrt(300 / (Math.PI * 100)), 6);
  });

  it("leaves the wait to the line itself in overload", () => {
    expect(waitForWorker({ ...load, utilization: 2 }).mean).toBeCloseTo(10, 6);
  });

  it("is never longer than people wait or the line allows", () => {
    for (const utilization of [0.5, 0.9, 0.99, 1]) {
      const { mean, variance } = waitForWorker({ ...load, utilization, maxWaitMs: 100 });
      expect(mean).toBeLessThanOrEqual(50 + 1e-9);
      expect(variance).toBeLessThanOrEqual(100 ** 2 / 4);
    }
    expect(waitForWorker({ ...load, utilization: 1, maxWaitMs: 100 }).mean).toBeGreaterThan(48);
  });
});

describe("groups of requests that take different times", () => {
  const hits = { weight: 0.9, moments: constant(10) };
  const misses = { weight: 0.1, moments: constant(500) };

  it("keeps the fast and the slow ones apart", () => {
    const all = mixture([hits, misses]);
    expect(quantile(all, 0.5)).toBeCloseTo(10, 2);
    expect(quantile(all, 0.85)).toBeCloseTo(10, 2);
    expect(quantile(all, 0.95)).toBeCloseTo(500, 2);
    expect(all.mean).toBeCloseTo(59, 12);
  });

  it("follows them through the steps before and after", () => {
    const all = sum(constant(5), sum(mixture([hits, misses]), constant(1)));
    expect(quantile(all, 0.5)).toBeCloseTo(16, 2);
    expect(quantile(all, 0.95)).toBeCloseTo(506, 2);
  });

  it("stays small, and keeps the mean and the variance", () => {
    let all = mixture([hits, misses]);
    let mean = all.mean;
    let variance = all.variance;
    for (let i = 1; i <= 12; i++) {
      const next = mixture([
        { weight: 0.7, moments: constant(i) },
        { weight: 0.3, moments: exponential(40 * i) },
      ]);
      all = sum(all, next);
      mean += next.mean;
      variance += next.variance;
    }
    expect(all.groups!.length).toBeLessThanOrEqual(4);
    const { groups = [] } = all;
    const share = groups.reduce((total, group) => total + group.share, 0);
    const average = groups.reduce((total, group) => total + group.share * group.mean, 0);
    const second = groups.reduce((t, g) => t + g.share * (g.variance + g.mean ** 2), 0);
    expect(share).toBeCloseTo(1, 9);
    expect(average / mean).toBeCloseTo(1, 9);
    expect((second - average ** 2) / variance).toBeCloseTo(1, 9);
  });

  it("makes one group of requests that take equally long", () => {
    const same = [hits, { weight: 0.1, moments: constant(10) }];
    expect(mixture(same).groups).toBeUndefined();
  });
});

describe("the last of two steps at the same time", () => {
  it("is exact for exponentials", () => {
    // The mean of the longest of two is a + b - ab / (a + b).
    const equal = last(exponential(100), exponential(100));
    expect(equal.mean).toBeCloseTo(150, 9);
    expect(equal.variance).toBeCloseTo(12_500, 6);
    expect(last(exponential(200), exponential(100)).mean).toBeCloseTo(300 - 200 / 3, 9);
  });

  it("is the longer one when both are fixed, and never shorter than either", () => {
    expect(last(constant(10), constant(30))).toEqual({ mean: 30, variance: 0 });
    expect(last(constant(10), constant(10))).toEqual({ mean: 10, variance: 0 });
    expect(last(constant(50), exponential(10)).mean).toBeGreaterThan(50);
    expect(last(ZERO, exponential(10))).toEqual(exponential(10));
  });

  it("does not depend on their order", () => {
    const a = mixture([
      { weight: 1, moments: exponential(10) },
      { weight: 1, moments: exponential(300) },
    ]);
    const one = last(a, exponential(80));
    const other = last(exponential(80), a);
    expect(one.mean).toBeCloseTo(other.mean, 9);
    expect(one.variance).toBeCloseTo(other.variance, 6);
  });
});
