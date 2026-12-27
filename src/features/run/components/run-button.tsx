"use client";

import { Play, Square } from "lucide-react";
import { primary, secondary } from "@/components/controls";
import { keyText } from "@/components/menu";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";

// Designing comes first. A run starts only when someone asks for it.
export function RunButton() {
  const running = useTopologyStore((s) => s.running);
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  const { toggleRun } = useDiagram();
  const Icon = running ? Square : Play;
  const keys = keyText("mod", "Enter");
  return (
    <button
      type="button"
      disabled={empty && !running}
      title={
        running
          ? `Stop and go back to the design (${keys})`
          : `Send traffic through it and see what breaks (${keys})`
      }
      onClick={toggleRun}
      className={`${running ? secondary : primary} min-w-21 px-3.5 disabled:opacity-40`}>
      <Icon className="size-3.5! fill-current" />
      {running ? "Stop" : "Run"}
    </button>
  );
}
