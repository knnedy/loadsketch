import { Icon } from "@iconify/react";
import type { DesignId } from "../designs";
import type { Part, Reading } from "../scene";

interface BodyProps {
  part: Part;
  reading: Reading;
  selected?: boolean;
  // Set when lines leave from the bottom, where Icons normally puts the name.
  tall?: boolean;
}

const Glyph = ({ icon, size }: { icon: string; size: number }) => (
  <Icon icon={icon} width={size} height={size} className="shrink-0" />
);

function Clean({ part, reading, selected }: BodyProps) {
  const { health, load, rate, value } = reading;
  return (
    <div
      className="node flex size-full flex-col justify-between rounded-[12px] border bg-card px-3.5 py-3"
      style={{
        borderColor: selected
          ? "var(--primary)"
          : health === "hot"
            ? "var(--hot-fill)"
            : "var(--border)",
        boxShadow: selected
          ? "0 0 0 1px var(--primary)"
          : "0 1px 2px oklch(0 0 0 / 5%)",
      }}>
      <div className="flex items-center gap-2.5">
        <Glyph icon={part.icon} size={20} />
        <span className="truncate text-sm font-semibold">{part.label}</span>
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="text-(--health-text)">{value}</span>
          {load !== null && health !== "hot" && (
            <span className="text-muted-foreground">{rate}</span>
          )}
        </div>
        {load !== null && (
          <div className="h-1 overflow-hidden rounded-full bg-(--track)">
            <div className="fill size-full rounded-full bg-(--health)" />
          </div>
        )}
      </div>
    </div>
  );
}

function Meter({ part, reading, selected }: BodyProps) {
  return (
    <div
      className="node relative flex size-full items-center gap-2.5 overflow-hidden rounded-[10px] bg-card px-3.5"
      style={{ boxShadow: selected ? "0 0 0 2px var(--primary)" : undefined }}>
      <div className="fill absolute inset-0 bg-(--health-tint)" />
      <span className="relative">
        <Glyph icon={part.icon} size={20} />
      </span>
      <span className="relative min-w-0 flex-1 truncate text-sm font-semibold">
        {part.label}
      </span>
      <span className="relative shrink-0 text-[13px]">{reading.value}</span>
    </div>
  );
}

function Icons({ part, reading, selected, tall }: BodyProps) {
  return (
    <div className="relative grid size-full place-items-center">
      <div
        className="node grid size-17 place-items-center rounded-[20px] bg-card"
        style={{
          boxShadow: selected
            ? "inset 0 0 0 2px var(--primary)"
            : "0 2px 8px oklch(0 0 0 / 7%)",
        }}>
        <Glyph icon={part.icon} size={32} />
      </div>
      {reading.load !== null && (
        <svg viewBox="0 0 84 84" aria-hidden className="absolute inset-0">
          {["var(--track)", "var(--health)"].map((stroke, i) => (
            <rect
              key={stroke}
              x="2"
              y="2"
              width="80"
              height="80"
              rx="26"
              pathLength="100"
              fill="none"
              stroke={stroke}
              strokeWidth="3.5"
              strokeLinecap={i ? "round" : undefined}
              strokeDasharray={i ? "100 200" : undefined}
              className={i ? "ring-load" : undefined}
              style={{ opacity: i && !reading.load ? 0 : 1 }}
            />
          ))}
        </svg>
      )}
      <div
        className={`absolute whitespace-nowrap ${tall ? "top-1/2 left-full ml-2.5 -translate-y-1/2" : "top-full left-1/2 mt-2 -translate-x-1/2 text-center"}`}>
        <div className="text-sm leading-5 font-semibold">{part.label}</div>
        <div className="text-[13px] leading-4.5 text-(--health-text)">
          {reading.value}
        </div>
      </div>
    </div>
  );
}

function Sidebar({ part, reading, selected }: BodyProps) {
  const alert = reading.health === "warm" || reading.health === "hot";
  return (
    <div
      className="node flex size-full items-center gap-2.5 rounded-lg border bg-card px-3"
      style={{
        borderColor: selected
          ? "var(--primary)"
          : alert
            ? "var(--health)"
            : "var(--border)",
        boxShadow: selected ? "0 0 0 1px var(--primary)" : undefined,
      }}>
      <Glyph icon={part.icon} size={18} />
      <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">
        {part.label}
      </span>
      {alert && (
        <span className="size-2 shrink-0 rounded-full bg-(--health)">
          <span className="sr-only">{reading.value}</span>
        </span>
      )}
    </div>
  );
}

const SOLID: Partial<Record<Reading["health"], [string, string]>> = {
  warm: ["var(--warm-fill)", "oklch(0.26 0.03 60)"],
  hot: ["var(--hot-fill)", "white"],
};

function Colour({ part, reading, selected }: BodyProps) {
  const [fill, text] = SOLID[reading.health] ?? [
    "var(--tint)",
    "var(--tint-text)",
  ];
  return (
    <div
      data-kind={part.kind}
      className="node flex size-full flex-col justify-between rounded-[16px] p-3"
      style={{
        background: fill,
        color: text,
        boxShadow: selected
          ? "0 0 0 2px var(--canvas), 0 0 0 4px var(--primary)"
          : undefined,
      }}>
      <div className="flex items-start justify-between">
        <span className="grid size-8 place-items-center rounded-[10px] bg-white text-neutral-800">
          <Glyph icon={part.icon} size={19} />
        </span>
        <span className="text-[13px] leading-5 font-medium">
          {reading.value}
        </span>
      </div>
      <span className="truncate text-sm font-semibold">{part.label}</span>
    </div>
  );
}

const bodies = {
  clean: Clean,
  meter: Meter,
  icons: Icons,
  sidebar: Sidebar,
  colour: Colour,
};

export function PartBody({ design, ...props }: BodyProps & { design: DesignId }) {
  const Body = bodies[design];
  return (
    <div
      data-health={props.reading.health}
      className="size-full"
      style={{ "--load": props.reading.load ?? 0 } as React.CSSProperties}>
      <Body {...props} />
    </div>
  );
}
