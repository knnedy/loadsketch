import { useViewportStore } from "@xyflow/react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";

// Below this zoom small text can't be read.
const FAR = 0.45;

// Whether to draw only what can be read from far away. A saved image has its
// own size, so there the zoom on screen doesn't matter.
export function useFar() {
  const drawAll = useTopologyStore((s) => s.drawAll);
  const zoomedOut = useViewportStore((s) => s.transform[2] < FAR);
  return drawAll ? drawAll === "simple" : zoomedOut;
}
