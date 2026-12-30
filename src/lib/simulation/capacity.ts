const compactFormat = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

// As it was set, for numbers that someone typed.
export const formatSet = (value: number) => compactFormat.format(value);

// What a run measures isn't exact enough for "637.1", so only small numbers
// keep a decimal.
export const formatRateCompact = (value: number) =>
  formatSet(Math.abs(value) >= 10 && Math.abs(value) < 1000 ? Math.round(value) : value);
