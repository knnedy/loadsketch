"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { Plus } from "lucide-react";
import {
  TopologyProvider,
  useTopologyStore,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import { Canvas } from "./canvas/canvas";
import { Finder, Shortcuts } from "./frame/dialogs";
import { Library } from "./frame/library";
import { Rail } from "./frame/rail";
import { MiniPlayer, Timeline } from "./frame/timeline";
import { TopBar } from "./frame/top-bar";
import { Panel } from "./panel/panel";
import { isNote } from "./kinds";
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
      else if (key === "\\") {
        run(() =>
          workspace.setFocus(workspace.showResults || workspace.showTimeline),
        );
      }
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
  const { openLibrary, library, closePanel, reveal, showResults, showTimeline } =
    useWorkspace();
  const store = useTopologyStoreApi();
  const [finding, setFinding] = useState(false);
  const [helping, setHelping] = useState(false);
  // With results closed, the panel opens only for what has settings.
  const chosen = useTopologyStore((s) => {
    const nodes = s.nodes.filter((node) => node.selected);
    if (nodes.length === 1 && isNote(nodes[0])) return false;
    return nodes.length > 0 || s.edges.some((edge) => edge.selected);
  });
  const open = chosen || showResults;
  // An opening panel may cover what was just selected.
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      const [node, more] = store.getState().nodes.filter((n) => n.selected);
      if (node && !more && !node.dragging) reveal(node.id);
    }, 200);
    return () => clearTimeout(timer);
  }, [open, reveal, store]);
  useShortcuts({ find: () => setFinding(true), help: () => setHelping(true) });
  return (
    <div className="flex h-full flex-col">
      <TopBar
        open={open}
        verdict={chosen || !showResults}
        onFind={() => setFinding(true)}
        onHelp={() => setHelping(true)}
      />
      <div data-panel={open || undefined} className="workspace-grid min-h-0 flex-1">
        <main className="flex min-h-0 min-w-0 flex-col">
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-[14px] bg-(--canvas) shadow-(--edge) max-sm:mx-2">
            <Canvas />
            <Rail />
            {!showTimeline && <MiniPlayer />}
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
          {showTimeline ? <Timeline /> : <div className="h-2.5 shrink-0" />}
        </main>
        <aside
          aria-label="Results and settings"
          data-open={open || undefined}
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
    <div ref={setHost} className="design h-dvh overflow-hidden">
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
