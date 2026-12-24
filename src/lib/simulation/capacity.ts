const compactFormat = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function formatRateCompact(value: number): string {
  return compactFormat.format(value);
}
