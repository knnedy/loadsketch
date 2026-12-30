import { expect, it } from "vitest";
import { goalTime, partsOf, readPercent, readTime } from "./goal-text";

const parts = (inTime: number, late: number, lost: number) => partsOf({ verdict: "close", inTime, late, lost, tight: null });

it("writes times the way people say them", () => {
  expect([10, 300, 1000, 1500, 60_000].map(goalTime)).toEqual(["10 ms", "300 ms", "1 s", "1.5 s", "60 s"]);
});

it.each([
  ["300", 300], ["300ms", 300], ["1.5 s", 1500], ["2 seconds", 2000], ["1,000", 1000], ["1", 10], ["999 s", 60_000],
  ["", null], ["soon", null], ["-5", null], ["0", null], ["1.2.3", null],
])("reads %j as a time", (text, ms) => expect(readTime(text)).toBe(ms));

it.each([["99", 99], ["99.95%", 99.9], ["100", 99.9], ["10", 80], ["", null], ["all", null]])(
  "reads %j as a part",
  (text, percent) => expect(readPercent(text)).toBe(percent),
);

it("has parts that add up, and never rounds up what is in time", () => {
  expect(parts(0.9199, 0.0401, 0.04)).toEqual({ inTime: "91.9%", late: "4.1%", lost: "4%" });
  expect(parts(0.99999, 0.00001, 0)).toEqual({ inTime: "100%", late: "0%", lost: "0%" });
  expect(parts(0.9996, 0.0002, 0.0002)).toEqual({ inTime: "99.9%", late: "0.1%", lost: "0%" });
  expect(parts(0, 0, 1)).toEqual({ inTime: "0%", late: "0%", lost: "100%" });
});
