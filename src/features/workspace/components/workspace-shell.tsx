"use client";

import { ActionsIsland } from "../islands/actions-island";
import { CanvasDock } from "../islands/canvas-dock";
import { ProjectIsland } from "../islands/project-island";
import { RunControls } from "@/features/run/components/run-controls";
import { RunSummary } from "@/features/run/components/run-summary";
import { ZoomControls } from "@/features/canvas/components/zoom-controls";
import { HistoryDialog } from "../panels/history-dialog";
import { NodeSearch } from "../panels/node-search";
import { ShareDialog } from "../panels/share-dialog";
import { ShortcutsDialog } from "../panels/shortcuts-dialog";
import { Canvas } from "@/features/canvas/components/canvas";
import { ConfigPanel } from "../inspector/config-panel";
import { EmptyState } from "./empty-state";
import { StatsChip } from "../islands/stats-chip";
import { SimulationProvider } from "@/features/run/store/simulation-provider";
import { TopologyProvider } from "@/features/diagram/store/topology-provider";
import { useGlobalShortcuts } from "../hooks/use-global-shortcuts";
import { useSimulationLoop } from "@/features/run/hooks/use-simulation-loop";
import { useSimulationSync } from "@/features/run/hooks/use-simulation-sync";
import { ReactFlowProvider } from "@xyflow/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { AppUser } from "@/features/auth/components/user-menu";
import type { RunSettings } from "@/lib/simulation/run-settings";
import type { InitialTopology } from "@/lib/topology/types";
import type { SnapshotSummary } from "../actions/snapshot-actions";
import type { TemplateSummary } from "../actions/template-actions";

interface WorkspaceShellProps {
  projectId: string;
  projectName: string;
  user: AppUser;
  initialTopology: InitialTopology;
  initialVersion: number;
  initialRun: RunSettings;
  userTemplates: TemplateSummary[];
  snapshots: SnapshotSummary[];
  shareToken?: string | null;
}

function WorkspaceLayout({
  projectId,
  projectName,
  user,
  userTemplates,
  snapshots,
  shareToken = null,
  initialVersion,
}: Omit<WorkspaceShellProps, "initialTopology" | "initialRun">) {
  useGlobalShortcuts();
  useSimulationSync();
  useSimulationLoop();

  return (
    <div className="flex h-screen w-full overflow-hidden">
      <div className="relative flex-1 overflow-hidden">
        <Canvas />
        <EmptyState />
        <ProjectIsland
          projectId={projectId}
          projectName={projectName}
          initialVersion={initialVersion}
        />
        <ActionsIsland user={user} />
        <RunControls />
        <RunSummary />
        <StatsChip />
        <CanvasDock userTemplates={userTemplates} />
        <ZoomControls />
      </div>
      <ConfigPanel />
      <HistoryDialog projectId={projectId} snapshots={snapshots} />
      <ShareDialog projectId={projectId} initialToken={shareToken} />
      <NodeSearch />
      <ShortcutsDialog />
    </div>
  );
}

export function WorkspaceShell({
  initialTopology,
  initialRun,
  ...layoutProps
}: WorkspaceShellProps) {
  return (
    <TooltipProvider delay={200}>
      <TopologyProvider initialTopology={initialTopology}>
        <SimulationProvider initialRun={initialRun}>
          <ReactFlowProvider>
            <WorkspaceLayout {...layoutProps} />
          </ReactFlowProvider>
        </SimulationProvider>
      </TopologyProvider>
    </TooltipProvider>
  );
}
