"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { ReactFlowProvider } from "@xyflow/react";
import { Eye, Waypoints } from "lucide-react";
import { CanvasLoading } from "@/components/canvas-loading";
import { Canvas } from "@/features/canvas/components/canvas";
import { DiagramActionsProvider } from "@/features/diagram/diagram-actions";
import { TopologyProvider } from "@/features/diagram/store/topology-provider";
import { RunButton } from "@/features/run/components/run-button";
import { Player } from "@/features/run/components/player";
import { ResultCard } from "@/features/run/components/result-card";
import { RunProvider } from "@/features/run/run-provider";
import type { RunSettings } from "@/lib/simulation/run-settings";
import type { InitialTopology } from "@/lib/topology/types";

const never = () => () => {};

// Anyone with the link can look around, change the traffic and take things
// down. It all stays in their own tab.
export function ShareViewer({
  projectName,
  initialTopology,
  initialRun,
}: {
  projectName: string;
  initialRun: RunSettings;
  initialTopology: InitialTopology;
}) {
  // The canvas needs to be measured, so there is nothing to draw on a server.
  const ready = useSyncExternalStore(never, () => true, () => false);
  if (!ready) return <CanvasLoading name={projectName} />;
  return (
    <TopologyProvider initialTopology={initialTopology} readOnly>
      <RunProvider initialRun={initialRun}>
        <ReactFlowProvider>
          <DiagramActionsProvider>
            <div className="flex h-dvh flex-col overflow-hidden">
              <header className="flex h-13 shrink-0 items-center gap-2 border-b px-3.5">
                <Link
                  href="/"
                  aria-label="Faultscape"
                  className="press grid size-9 place-items-center rounded-lg text-primary hover:bg-(--hover)">
                  <Waypoints className="size-5" />
                </Link>
                <h1 className="truncate text-sm font-semibold">{projectName}</h1>
                <span className="flex shrink-0 items-center gap-1.5 px-1 text-xs text-muted-foreground">
                  <Eye className="size-3.5" />
                  View only
                </span>
                <span className="ml-auto">
                  <RunButton />
                </span>
              </header>
              <main className="relative min-h-0 flex-1 bg-(--canvas)">
                <Canvas />
                <ResultCard />
                <Player />
              </main>
            </div>
          </DiagramActionsProvider>
        </ReactFlowProvider>
      </RunProvider>
    </TopologyProvider>
  );
}
