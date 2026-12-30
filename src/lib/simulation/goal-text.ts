import type { GoalResult } from "./goal";

// A time someone chose: 300 ms, 1 s, 1.5 s.
export const goalTime = (ms: number) => (ms < 1000 ? `${ms} ms` : `${Math.round(ms / 10) / 100} s`);

// One in 10,000 is too few to say something about.
const NOTHING = 1e-4;
const NONE = 0.0005;

// The three parts in tenths of a percent, which always add up to 100. What is in
// time is rounded down, so it never promises more than there is.
export function partsOf({ inTime, lost }: GoalResult) {
  const early = inTime >= 1 - NOTHING ? 1000 : Math.floor(inTime * 1000);
  const gone = lost < NONE ? 0 : Math.min(1000 - early, Math.round(lost * 1000));
  const text = (tenths: number) => `${tenths / 10}%`;
  return { inTime: text(early), late: text(1000 - early - gone), lost: text(gone) };
}
