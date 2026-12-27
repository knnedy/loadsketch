"use client";

import { useState } from "react";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { buildProjectPreview } from "@/lib/topology/preview";

// The design as it was when the window opened.
export function useDesignPicture() {
  const store = useTopologyStoreApi();
  const [picture] = useState(() => {
    const { nodes, edges } = store.getState();
    return buildProjectPreview(nodes, edges, { named: true });
  });
  return picture;
}
