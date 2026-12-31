import { useViewportStore } from "@xyflow/react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";

// Below the first, the small text of a card can't be read, and below the second
// not even its name.
const NEAR = 0.8;
const FAR = 0.45;

export type Detail = "full" | "simple" | "logo";

// How much of a card to draw at this distance. A saved image has its own size,
// so there the zoom on screen doesn't matter.
export function useDetail(): Detail {
  const drawAll = useTopologyStore((s) => s.drawAll);
  const zoomed = useViewportStore(({ transform: [, , zoom] }): Detail =>
    zoom >= NEAR ? "full" : zoom >= FAR ? "simple" : "logo",
  );
  return drawAll ?? zoomed;
}
