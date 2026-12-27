"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { Download, Eye } from "lucide-react";
import { Brand } from "@/components/brand";
import { secondary } from "@/components/buttons";
import { CanvasLoading } from "@/components/canvas-loading";
import { ThemeButton } from "@/components/theme-button";
import { Canvas } from "@/features/canvas/components/canvas";
import { ExportDialog } from "@/features/canvas/export/export-dialog";
import { useDiagramFiles } from "@/features/canvas/export/use-diagram-files";
import { DiagramActionsProvider } from "@/features/diagram/diagram-actions";
import { TopologyProvider, useTopologyStore } from "@/features/diagram/store/topology-provider";
import { RunButton } from "@/features/run/components/run-button";
import { Player } from "@/features/run/components/player";
import { ResultCard } from "@/features/run/components/result-card";
import { RunProvider } from "@/features/run/run-provider";
import type { RunSettings } from "@/lib/simulation/run-settings";
import type { InitialTopology } from "@/lib/topology/types";
import { CopyButton, type SaveCopy } from "./copy-button";

const never = () => () => {};
const nothing = () => {};

function ExportButton({ name }: { name: string }) {
  // A visitor opens no files, so there is nothing to report.
  const files = useDiagramFiles(name, nothing);
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  return (
    <>
      <button type="button" aria-label="Export" disabled={empty} onClick={files.openExport} className={`${secondary} shrink-0 disabled:opacity-40`}>
        <Download />
        <span className="max-md:hidden">Export</span>
      </button>
      <ExportDialog files={files} />
    </>
  );
}

// Anyone with the link can look around, change the traffic and take things
// down. It all stays in their own tab.
export function ShareViewer({
  projectName,
  initialTopology,
  initialRun,
  account,
  saveCopy,
}: {
  projectName: string;
  initialRun: RunSettings;
  initialTopology: InitialTopology;
  // The account menu, for someone who is signed in. It has the theme too.
  account?: ReactNode;
  // Makes a project of it. Without an account the copy stays in the browser.
  saveCopy?: SaveCopy;
}) {
  // The canvas needs to be measured, so there is nothing to draw on a server.
  const ready = useSyncExternalStore(never, () => true, () => false);
  if (!ready) return <CanvasLoading name={projectName} words="wide" />;
  return (
    <TopologyProvider initialTopology={initialTopology} readOnly>
      <RunProvider initialRun={initialRun}>
        <ReactFlowProvider>
          <DiagramActionsProvider>
            <div className="flex h-dvh flex-col overflow-hidden">
              <header className="relative flex h-13 shrink-0 items-center gap-2 border-b px-3.5">
                <Brand words="wide" />
                <span aria-hidden className="mr-1 h-5 w-px bg-border max-md:hidden" />
                <h1 className="truncate text-sm font-semibold">{projectName}</h1>
                <span className="flex shrink-0 items-center gap-1.5 px-1 text-xs text-muted-foreground max-sm:sr-only">
                  <Eye className="size-3.5" />
                  View only
                </span>
                <div className="ml-auto flex shrink-0 items-center gap-2">
                  <RunButton />
                  <ExportButton name={projectName} />
                  <CopyButton name={projectName} saveCopy={saveCopy} />
                  {account ?? <ThemeButton />}
                </div>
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
