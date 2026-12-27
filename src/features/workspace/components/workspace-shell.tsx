"use client";

import "../workspace.css";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { Plus } from "lucide-react";
import type { AppUser } from "@/features/auth/components/user-menu";
import { Canvas } from "@/features/canvas/components/canvas";
import { DiagramActionsProvider, useDiagram } from "@/features/diagram/diagram-actions";
import {
  TopologyProvider,
  useTopologyStore,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import { RunDock } from "@/features/run/components/run-dock";
import { RunProvider } from "@/features/run/run-provider";
import type { RunSettings } from "@/lib/simulation/run-settings";
import { isNote } from "@/lib/topology/kinds";
import type { InitialTopology } from "@/lib/topology/types";
import type { SnapshotSummary } from "../actions/snapshot-actions";
import type { TemplateSummary } from "../actions/template-actions";
import { Library } from "../frame/library";
import { Rail } from "../frame/rail";
import { TopBar } from "../frame/top-bar";
import { useSettingsView } from "../hooks/use-settings-view";
import { useShortcuts } from "../hooks/use-shortcuts";
import { HistoryDialog } from "../panels/history-dialog";
import { SaveTemplateDialog } from "../panels/save-template-dialog";
import { ShareDialog } from "../panels/share-dialog";
import { Shortcuts } from "../panels/shortcuts";
import { Settings } from "../settings/settings";

interface WorkspaceShellProps {
  projectId: string;
  projectName: string;
  user: AppUser;
  initialTopology: InitialTopology;
  initialVersion: number;
  initialRun: RunSettings;
  userTemplates: TemplateSummary[];
  snapshots: SnapshotSummary[];
  shareToken: string | null;
}

// Whether something with settings is selected. Pressing a card selects it, but
// the settings wait for the release, so they never open under a drag.
function useSettingsOpen() {
  // A note is edited where it is, so it opens no settings.
  const chosen = useTopologyStore((s) => {
    const nodes = s.nodes.filter((node) => node.selected);
    if (nodes.length === 1 && isNote(nodes[0])) return false;
    return nodes.length > 0 || s.edges.some((edge) => edge.selected);
  });
  const store = useTopologyStoreApi();
  const justPlaced = useTopologyStore((s) => {
    const nodes = s.nodes.filter((node) => node.selected);
    return nodes.length === 1 && nodes[0].id === s.placed;
  });
  const [held, setHeld] = useState(false);
  const open = chosen && !held && !justPlaced;
  useEffect(() => {
    const release = () => setHeld(false);
    addEventListener("pointerup", release, true);
    addEventListener("pointercancel", release, true);
    return () => {
      removeEventListener("pointerup", release, true);
      removeEventListener("pointercancel", release, true);
    };
  }, []);
  const hold = () => {
    setHeld(!open);
    store.setState({ placed: null });
  };
  return { open, hold };
}

function AddButton() {
  const library = useTopologyStore((s) => s.library);
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  if (library) return null;
  return (
    <button
      type="button"
      aria-label="Add a component"
      onClick={() => openLibrary({ tab: "components", once: true })}
      className="press absolute right-3 bottom-3 grid size-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg sm:hidden">
      <Plus className="size-5" />
    </button>
  );
}

// The tools run down the whole side, so nothing in them moves when the run
// opens or closes.
function Workspace(
  props: Omit<WorkspaceShellProps, "initialTopology" | "initialRun">,
) {
  const { projectId, userTemplates, snapshots, shareToken } = props;
  const { select } = useDiagram();
  const { open, hold } = useSettingsOpen();
  useSettingsView(open);
  useShortcuts();
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <TopBar {...props} />
      <div className="flex min-h-0 flex-1">
        <Rail />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1">
            <main
              onPointerDownCapture={hold}
              className="relative min-w-0 flex-1 overflow-hidden bg-(--canvas)">
              <Canvas />
              <Library userTemplates={userTemplates} />
              <AddButton />
            </main>
            {open && (
              <aside aria-label="Settings" className="side-panel flex min-h-0 flex-col">
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => select([])}
                  className="press absolute top-0 right-1/2 z-10 hidden h-6 w-20 translate-x-1/2 place-items-center max-lg:grid">
                  <span className="h-1 w-9 rounded-full bg-(--line)" />
                </button>
                <Settings />
              </aside>
            )}
          </div>
          <RunDock />
        </div>
      </div>
      <Shortcuts />
      <HistoryDialog projectId={projectId} snapshots={snapshots} />
      <ShareDialog projectId={projectId} initialToken={shareToken} />
      <SaveTemplateDialog />
    </div>
  );
}

// Low windows start with the run closed to one line.
function RoomForRun() {
  const store = useTopologyStoreApi();
  useState(() =>
    store.setState({
      showRun: matchMedia("(min-width: 640px) and (min-height: 700px)").matches,
    }),
  );
  return null;
}

const never = () => () => {};

export function WorkspaceShell({
  initialTopology,
  initialRun,
  ...props
}: WorkspaceShellProps) {
  // The canvas needs to be measured, so there is nothing to draw on a server.
  const ready = useSyncExternalStore(never, () => true, () => false);
  if (!ready) return <div className="h-dvh" />;
  return (
    <TopologyProvider initialTopology={initialTopology}>
      <RoomForRun />
      <RunProvider initialRun={initialRun}>
        <ReactFlowProvider>
          <DiagramActionsProvider>
            <Workspace {...props} />
          </DiagramActionsProvider>
        </ReactFlowProvider>
      </RunProvider>
    </TopologyProvider>
  );
}
