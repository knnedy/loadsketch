"use client";

import dynamic from "next/dynamic";

// The canvas is a lot of code, and it can only be drawn once it is measured.
export const LiveStage = dynamic(() => import("./stage"), {
  ssr: false,
  loading: () => null,
});
