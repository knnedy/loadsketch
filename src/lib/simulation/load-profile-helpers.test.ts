import { describe, expect, it } from "vitest";
import {
  STEADY,
  profileLabel,
} from "./load-profile";

describe("profileLabel", () => {
  it("names each shape with its multiplier", () => {
    expect(profileLabel(STEADY)).toBe("steady");
    expect(
      profileLabel({ kind: "spike", startS: 0, durationS: 1, factor: 4 }),
    ).toBe("4× spike");
    expect(profileLabel({ kind: "step", startS: 0, factor: 3 })).toBe(
      "3× surge",
    );
    expect(
      profileLabel({
        kind: "ramp",
        startS: 0,
        durationS: 1,
        from: 1,
        to: 5,
      }),
    ).toBe("1×→5× ramp");
  });

  it("keeps fractional multipliers short", () => {
    expect(
      profileLabel({ kind: "spike", startS: 0, durationS: 1, factor: 0.5 }),
    ).toBe("0.5× spike");
    expect(profileLabel({ kind: "step", startS: 0, factor: 1.234 })).toBe(
      "1.23× surge",
    );
  });
});
