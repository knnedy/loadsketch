"use client";

import { formatRateCompact } from "@/lib/simulation/capacity";
import { formatLatency } from "@/lib/simulation/latency-display";
import { useRun } from "../run-provider";

const percent = (share: number) =>
  `${share < 1 ? Math.min(99.9, Math.floor(share * 1000) / 10) : 100}%`;

// The whole run in three figures. The first two also name the colours.
export function Totals() {
  const { answered, lost } = useRun((s) => s.findings);
  const p99 = useRun((s) => s.run.summary?.latency?.p99);
  const items: { name: string; value: string; sign?: string; hot?: boolean }[] = [
    { name: "answered", value: percent(answered), sign: "var(--answered)" },
    { name: "lost", value: formatRateCompact(lost), sign: "var(--hot-fill)", hot: lost >= 1 },
  ];
  if (p99) items.push({ name: "slowest 1%", value: formatLatency(p99) });
  return (
    <ul aria-label="The whole run" className="flex shrink-0 gap-5 border-t px-4 py-3">
      {items.map(({ name, value, sign, hot }) => (
        <li key={name}>
          <span className={`block text-[15px] leading-5 font-semibold ${hot ? "text-(--hot)" : ""}`}>
            {value}
          </span>
          <span className="flex items-center gap-1.5 text-xs leading-4 whitespace-nowrap text-muted-foreground">
            {sign && <span aria-hidden className="size-2 rounded-xs" style={{ background: sign }} />}
            {name}
          </span>
        </li>
      ))}
    </ul>
  );
}
