"use client";

import { useState } from "react";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";

// Small screens start with only the headline of the results.
export function RoomForRun() {
  const store = useTopologyStoreApi();
  useState(() =>
    store.setState({
      showRun: matchMedia("(min-width: 640px) and (min-height: 560px)").matches,
    }),
  );
  return null;
}
