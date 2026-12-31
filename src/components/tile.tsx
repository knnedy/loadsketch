"use client";

import { Logo } from "./logo";

// A logo on the soft tint of its kind.
export function Tile({
  icon,
  kind,
  size = 32,
}: {
  icon: string;
  kind: string;
  size?: number;
}) {
  return (
    <span
      data-kind={kind}
      className="grid shrink-0 place-items-center rounded-[28%] bg-(--tint) text-(--tint-text)"
      style={{ width: size, height: size }}>
      <Logo icon={icon} size={size * 0.56} />
    </span>
  );
}
