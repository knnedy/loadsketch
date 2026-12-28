"use client";

import { CopyPlus } from "lucide-react";
import { quiet } from "@/components/buttons";
import { useCopy, type SaveCopy } from "@/components/use-copy";
import { useTopologyStore, useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { useRunApi } from "@/features/run/run-provider";
import { settingsOf } from "@/features/run/store/run-store";

// The copy is what is on screen, with the visitor's own traffic and outages.
export function CopyButton({ name, saveCopy }: { name: string; saveCopy?: SaveCopy }) {
  const topology = useTopologyStoreApi();
  const run = useRunApi();
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  const { copy, busy, says } = useCopy(saveCopy, "top-full right-3 mt-1");
  const start = () => {
    const { nodes, edges } = topology.getState();
    copy(name, { nodes, edges, run: settingsOf(run.getState()) });
  };
  return (
    <>
      <button
        type="button"
        aria-label="Make a copy"
        aria-busy={busy}
        disabled={empty || busy}
        title="Make your own copy to change. This one stays as it is"
        onClick={start}
        className={`${quiet} shrink-0 disabled:opacity-40`}>
        <CopyPlus />
        <span className="max-sm:hidden">{busy ? "Copying…" : "Make a copy"}</span>
      </button>
      {says}
    </>
  );
}
