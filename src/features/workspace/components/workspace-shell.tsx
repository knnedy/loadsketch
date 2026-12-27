"use client";

import "../workspace.css";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import type { AppUser } from "@/features/auth/components/user-menu";
import { CanvasLoading } from "@/components/canvas-loading";
import { Canvas } from "@/features/canvas/components/canvas";
import { DiagramActionsProvider, useDiagram } from "@/features/diagram/diagram-actions";
import {
  TopologyProvider,
  useTopologyStore,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import { Player } from "@/features/run/components/player";
import { ResultCard } from "@/features/run/components/result-card";
import { RunProvider } from "@/features/run/run-provider";
import type { RunSettings } from "@/lib/simulation/run-settings";
import { isNote } from "@/lib/topology/kinds";
import type { InitialTopology } from "@/lib/topology/types";
import type { SnapshotSummary } from "../actions/snapshot-actions";
import type { TemplateSummary } from "../actions/template-actions";
import { accountPlace, browserPlace } from "../autosave/place";
import { Dock } from "../frame/dock";
import { Library } from "../frame/library";
import { TopBar } from "../frame/top-bar";
import { useSettingsView } from "../hooks/use-settings-view";
import { useShortcuts } from "../hooks/use-shortcuts";
import { HistoryDialog } from "../panels/history-dialog";
import { NeedsAccount } from "../panels/needs-account";
import { SaveTemplateDialog } from "../panels/save-template-dialog";
import { ShareDialog } from "../panels/share-dialog";
import { Shortcuts } from "../panels/shortcuts";
import { Settings } from "../settings/settings";

interface WorkspaceShellProps {
  projectName: string;
  initialTopology: InitialTopology;
  initialVersion: number;
  initialRun: RunSettings;
  // Without one, the design is only in this browser.
  account?: {
    projectId: string;
    user: AppUser;
    userTemplates: TemplateSummary[];
    snapshots: SnapshotSummary[];
    shareToken: string | null;
  };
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

function Workspace(
  props: Omit<WorkspaceShellProps, "initialTopology" | "initialRun">,
) {
  const { account, projectName, initialVersion } = props;
  const [name, setName] = useState(projectName);
  const [place] = useState(() =>
    account ? accountPlace(account.projectId) : browserPlace,
  );
  const { select } = useDiagram();
  const { open, hold } = useSettingsOpen();
  useSettingsView(open);
  useShortcuts();
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <TopBar
        place={place}
        name={name}
        onRename={setName}
        initialVersion={initialVersion}
        user={account?.user}
      />
      <main className="relative min-h-0 flex-1 overflow-hidden bg-(--canvas)">
        <div className="absolute inset-0" onPointerDownCapture={hold}>
          <Canvas />
        </div>
        <ResultCard />
        <Player />
        <Dock />
        <Library userTemplates={account?.userTemplates} />
        {open && (
          <aside aria-label="Settings" className="side-panel panel flex min-h-0 flex-col">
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
      </main>
      <Shortcuts />
      {account ? (
        <>
          <HistoryDialog projectId={account.projectId} versions={account.snapshots} />
          <ShareDialog projectId={account.projectId} initialToken={account.shareToken} />
          <SaveTemplateDialog projectName={name} />
        </>
      ) : (
        <NeedsAccount />
      )}
    </div>
  );
}

// Small screens start with only the headline of the results.
function RoomForRun() {
  const store = useTopologyStoreApi();
  useState(() =>
    store.setState({
      showRun: matchMedia("(min-width: 640px) and (min-height: 560px)").matches,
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
  if (!ready) return <CanvasLoading name={props.projectName} />;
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
