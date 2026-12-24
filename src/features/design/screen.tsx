"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { ReactFlowProvider, useReactFlow, type Viewport } from "@xyflow/react";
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
import { TopBar } from "./frame/top-bar";
import { Panel } from "./panel/panel";
import { Run } from "./run/run";
import { isNote } from "@/lib/topology/kinds";
import { sample } from "@/lib/topology/sample";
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
        run(() => workspace.setFocus(workspace.showRun));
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

// The settings may cover what was just selected. The view moves aside to show
// it, and back when they close, unless someone moved it in between.
function useSettingsView(open: boolean) {
  const { reveal } = useWorkspace();
  const store = useTopologyStoreApi();
  const { getViewport, setViewport } = useReactFlow();
  useEffect(() => {
    if (!open) return;
    const before = getViewport();
    let after: Viewport | null = null;
    const settle = setTimeout(() => {
      const { nodes, edges } = store.getState();
      const [node, more] = nodes.filter((n) => n.selected);
      const link = edges.find((edge) => edge.selected);
      if (node && !more && !node.dragging) reveal(node.id, true);
      else if (!node && link) reveal(link.target, true);
    }, 60);
    const settled = setTimeout(() => {
      after = getViewport();
    }, 450);
    return () => {
      clearTimeout(settle);
      clearTimeout(settled);
      const now = getViewport();
      if (after && after.x === now.x && after.y === now.y && after.zoom === now.zoom) {
        setViewport(before, { duration: 200 });
      }
    };
  }, [open, reveal, store, getViewport, setViewport]);
}

function Workspace() {
  const { openLibrary, library, select } = useWorkspace();
  const [finding, setFinding] = useState(false);
  const [helping, setHelping] = useState(false);
  // A note is edited where it is, so it opens no settings.
  const chosen = useTopologyStore((s) => {
    const nodes = s.nodes.filter((node) => node.selected);
    if (nodes.length === 1 && isNote(nodes[0])) return false;
    return nodes.length > 0 || s.edges.some((edge) => edge.selected);
  });
  // Pressing a card selects it. The settings wait for the release, so they
  // never open under a drag.
  const [held, setHeld] = useState(false);
  const open = chosen && !held;
  useEffect(() => {
    const release = () => setHeld(false);
    addEventListener("pointerup", release, true);
    addEventListener("pointercancel", release, true);
    return () => {
      removeEventListener("pointerup", release, true);
      removeEventListener("pointercancel", release, true);
    };
  }, []);
  useSettingsView(open);
  useShortcuts({ find: () => setFinding(true), help: () => setHelping(true) });
  return (
    <div className="flex h-full flex-col">
      <TopBar onFind={() => setFinding(true)} onHelp={() => setHelping(true)} />
      <div className="flex min-h-0 flex-1">
        <Rail onHelp={() => setHelping(true)} />
        <main
          onPointerDownCapture={() => setHeld(!open)}
          className="relative min-w-0 flex-1 overflow-hidden bg-(--canvas)">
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
            <Panel />
          </aside>
        )}
      </div>
      <Run />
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
