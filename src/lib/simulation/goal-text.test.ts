import { expect, it } from "vitest";
import { goalTime, partsOf } from "./goal-text";

const parts = (inTime: number, late: number, lost: number) => partsOf({ verdict: "close", inTime, late, lost, tight: null });

it("writes times the way people say them", () => {
  expect([10, 300, 1000, 1500, 60_000].map(goalTime)).toEqual(["10 ms", "300 ms", "1 s", "1.5 s", "60 s"]);
});

it("has parts that add up, and never rounds up what is in time", () => {
  expect(parts(0.9199, 0.0401, 0.04)).toEqual({ inTime: "91.9%", late: "4.1%", lost: "4%" });
  expect(parts(0.99999, 0.00001, 0)).toEqual({ inTime: "100%", late: "0%", lost: "0%" });
  expect(parts(0.9996, 0.0002, 0.0002)).toEqual({ inTime: "99.9%", late: "0.1%", lost: "0%" });
  expect(parts(0, 0, 1)).toEqual({ inTime: "0%", late: "0%", lost: "100%" });
});
