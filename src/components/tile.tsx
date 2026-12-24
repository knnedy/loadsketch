"use client";

import { Icon } from "@iconify/react";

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
      <Icon icon={icon} width={size * 0.56} height={size * 0.56} />
    </span>
  );
}
