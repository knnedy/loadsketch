"use client";

import Link from "next/link";
import { create } from "zustand";
import { secondary } from "@/components/buttons";

// How the example on this page is opened, from when it is on screen.
export const useStage = create<{ open: (() => void) | null; busy: boolean }>(() => ({
  open: null,
  busy: false,
}));

// Goes on with the running example in the canvas. Before it is there, and in a
// new tab, it is a link to the example as it was.
export function OpenThis({ example }: { example: string }) {
  const { open, busy } = useStage();
  return (
    <Link
      href={example}
      aria-busy={busy}
      title="Go on with the design below in the canvas, with everything you changed"
      onClick={(event) => {
        if (!open || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        if (!busy) open();
      }}
      className={`${secondary} h-11! px-5! text-sm!`}>
      {busy ? "Opening…" : "Open this one"}
    </Link>
  );
}
