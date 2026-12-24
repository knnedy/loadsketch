import { describe, expect, it } from "vitest";
import { findCapacity, recordRun, type Overrides } from "./scene";
import type { LoadProfile } from "@/lib/simulation/load-profile";

const spike: LoadProfile = {
  kind: "spike",
  startS: 60,
  durationS: 120,
  factor: 3,
};
const lost = (overrides: Overrides) => {
  const { summary } = recordRun(overrides, spike);
  return summary.dropped + summary.lost;
};

describe("the preview scene", () => {
  it("breaks at PostgreSQL during the spike", () => {
    const { summary } = recordRun({}, spike);
    expect(summary.bottleneck?.id).toBe("db");
    expect(summary.firstFailureAt).toBeGreaterThan(60);
  });

  it("finds the smallest capacity that loses nothing", () => {
    const capacity = findCapacity("db", {}, spike)!;
    expect(lost({ db: { capacity } })).toBe(0);
    expect(lost({ db: { capacity: capacity - 10 } })).toBeGreaterThan(0);
  });

  it("says so when capacity in one place is not enough", () => {
    const heavy: LoadProfile = { ...spike, factor: 8 };
    expect(findCapacity("db", {}, heavy)).toBeNull();
  });
});
