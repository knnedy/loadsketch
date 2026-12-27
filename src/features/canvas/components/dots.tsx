"use client";

import { Background, BackgroundVariant, useViewportStore } from "@xyflow/react";

const GAP = 24;
const SIZE = 2;

// The dots stay as large when zoomed out, and thin out instead of crowding.
export function Dots() {
  const zoom = useViewportStore((s) => s.transform[2]);
  const apart = zoom < 0.3 ? 4 : zoom < 0.6 ? 2 : 1;
  return (
    <Background
      variant={BackgroundVariant.Dots}
      gap={GAP * apart}
      size={SIZE / Math.min(zoom, 1)}
      color="var(--dot)"
    />
  );
}
