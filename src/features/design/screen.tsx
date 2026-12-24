"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { Plus } from "lucide-react";
import { TopologyProvider, useTopologyStore } from "@/features/diagram/store/topology-provider";
import { Canvas } from "./canvas/canvas";
import { Finder, Shortcuts } from "./frame/dialogs";
import { Library } from "./frame/library";
import { Rail } from "./frame/rail";
import { Timeline } from "./frame/timeline";
import { TopBar } from "./frame/top-bar";
import { Panel } from "./panel/panel";
import { sample } from "./sample";
import { useWorkspace, WorkspaceProvider } from "./use-workspace";

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement && target.type !== "range"));

function useShortcuts(open: { find: () => void; help: () => void }) {
  const workspace = useWorkspace();
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const { library, openLibrary, playback } = workspace;
    const command = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    const run = (action: () => void) => {
      event.preventDefault();
      action();
    };
    if (command && key === "k") {
      run(() => openLibrary(library ? null : { tab: "components", once: true }));
      return;
    }
    if (isTyping(event.target)) return;
    if (command) {
      if (key === "z") run(event.shiftKey ? workspace.redo : workspace.undo);
      else if (key === "d") run(workspace.duplicate);
      else if (key === "g") run(workspace.addGroup);
      else if (key === "0") run(workspace.showAll);
      else if (key === "a") run(workspace.selectAll);
      return;
    }
    const button = event.target instanceof HTMLButtonElement;
    if (key === "escape") {
      if (library) openLibrary(null);
      else workspace.select([]);
    } else if (key === "delete" || key === "backspace") {
      run(workspace.remove);
    } else if (key === "/") {
      run(open.find);
    } else if (key === "?") {
      run(open.help);
    } else if (key === " " && !button) {
      run(playback.getState().toggle);
    }
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, []);
}

function Workspace() {
  const { openLibrary, library, closePanel, showResults } = useWorkspace();
  const [finding, setFinding] = useState(false);
  const [helping, setHelping] = useState(false);
  // On small screens the panel is a sheet, open while it has something to say.
  const chosen = useTopologyStore(
    (s) => s.nodes.some((n) => n.selected) || s.edges.some((e) => e.selected),
  );
  useShortcuts({ find: () => setFinding(true), help: () => setHelping(true) });
  return (
    <div className="flex h-full flex-col">
      <TopBar onHelp={() => setHelping(true)} />
      <div className="workspace-grid min-h-0 flex-1">
        <Rail onFind={() => setFinding(true)} onHelp={() => setHelping(true)} />
        <main className="flex min-h-0 min-w-0 flex-col">
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-[14px] border bg-(--canvas) max-sm:mx-2">
            <Canvas />
            <Library />
            {!library && (
              <button
                type="button"
                aria-label="Add a component"
                onClick={() => openLibrary({ tab: "components", once: true })}
                className="press absolute right-3 bottom-3 grid size-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg sm:hidden">
                <Plus className="size-5" />
              </button>
            )}
          </div>
          <Timeline />
        </main>
        <aside
          aria-label="Results and settings"
          data-open={chosen || showResults || undefined}
          className="side-panel flex min-h-0 flex-col">
          <button
            type="button"
            aria-label="Close"
            onClick={closePanel}
            className="press absolute top-0 right-1/2 z-10 hidden h-6 w-20 translate-x-1/2 place-items-center max-lg:grid">
            <span className="h-1 w-9 rounded-full bg-(--line)" />
          </button>
          <Panel />
        </aside>
      </div>
      <Finder open={finding} onOpenChange={setFinding} />
      <Shortcuts open={helping} onOpenChange={setHelping} />
    </div>
  );
}

export function DesignScreen() {
  const [host, setHost] = useState<HTMLElement | null>(null);
  return (
    <div ref={setHost} className="design h-[calc(100dvh-2rem)] overflow-hidden">
      <TopologyProvider initialTopology={sample}>
        <ReactFlowProvider>
          {host && (
            <WorkspaceProvider host={host}>
              <Workspace />
            </WorkspaceProvider>
          )}
        </ReactFlowProvider>
      </TopologyProvider>
    </div>
  );
}
