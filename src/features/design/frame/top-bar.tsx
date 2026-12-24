"use client";

import { useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { useReactFlow } from "@xyflow/react";
import { useTheme } from "next-themes";
import {
  Check,
  ChevronDown,
  CircleAlert,
  Download,
  FileUp,
  ImageDown,
  Keyboard,
  Maximize,
  PanelRight,
  Redo2,
  Search,
  Share2,
  TriangleAlert,
  Undo2,
  Wand2,
  Waypoints,
} from "lucide-react";
import {
  useTopologyStore,
  useTopologyStoreApi,
  useTopologyTemporalStore,
} from "@/features/diagram/store/topology-provider";
import { downloadText, downloadUrl } from "@/lib/download";
import { renderCanvasToPng } from "@/lib/export-image";
import { parseTopology, serializeTopology } from "@/lib/topology/io";
import { MAX_LABEL_LENGTH } from "@/lib/topology/limits";
import { clock, SECONDS } from "../recording";
import { useWorkspace } from "../use-workspace";
import { CheckItem, Divider, Item, popup } from "./menu";

const iconButton =
  "press grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4";

function useFiles(onError: (message: string) => void) {
  const store = useTopologyStoreApi();
  const { getNodes, getNodesBounds } = useReactFlow();
  const { load, outages, setLoad, setOutages, showAll } = useWorkspace();
  return {
    saveImage: async () => {
      try {
        const image = await renderCanvasToPng(getNodesBounds(getNodes()));
        downloadUrl(image, "faultscape-diagram.png");
      } catch {
        onError("The image couldn't be made. Try again once every logo has loaded.");
      }
    },
    saveFile: () => {
      const { nodes, edges } = store.getState();
      const run = { profile: load, down: outages.map((outage) => outage.id) };
      downloadText(serializeTopology(nodes, edges, run), "faultscape-diagram.json", "application/json");
    },
    openFile: () => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "application/json,.json";
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          const { nodes, edges, run } = parseTopology(await file.text());
          store.getState().replaceTopology(nodes, edges);
          setLoad(run.profile);
          setOutages(run.down.map((id) => ({ id, from: 0, until: SECONDS })));
          showAll();
        } catch (error) {
          onError(error instanceof Error ? error.message : "That file couldn't be opened.");
        }
      };
      input.click();
    },
  };
}

function MainMenu({ onHelp }: { onHelp: () => void }) {
  const { host, tidy, showAll } = useWorkspace();
  const [error, setError] = useState<string | null>(null);
  const { saveImage, saveFile, openFile } = useFiles(setError);
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  const showMiniMap = useTopologyStore((s) => s.showMiniMap);
  const toggleMiniMap = useTopologyStore((s) => s.toggleMiniMap);
  const snapToGrid = useTopologyStore((s) => s.snapToGrid);
  const toggleSnapToGrid = useTopologyStore((s) => s.toggleSnapToGrid);
  return (
    <>
      <Menu.Root onOpenChange={() => setError(null)}>
        <Menu.Trigger aria-label="Menu" className="press flex h-9 items-center gap-1 rounded-lg px-2 hover:bg-(--hover) data-popup-open:bg-(--hover)">
          <Waypoints className="size-5 text-primary" />
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </Menu.Trigger>
        <Menu.Portal container={host}>
          <Menu.Positioner align="start" sideOffset={6} className="z-50 outline-none">
            <Menu.Popup className={popup}>
              <Item icon={<Wand2 />} disabled={empty} onSelect={tidy}>Tidy up</Item>
              <Item icon={<Maximize />} disabled={empty} keys={["mod", "0"]} onSelect={showAll}>Show everything</Item>
              <CheckItem checked={showMiniMap} onChange={toggleMiniMap}>Small map</CheckItem>
              <CheckItem checked={snapToGrid} onChange={toggleSnapToGrid}>Snap to grid</CheckItem>
              <CheckItem checked={dark} onChange={() => setTheme(dark ? "light" : "dark")}>Dark colours</CheckItem>
              <Divider />
              <Item icon={<ImageDown />} disabled={empty} onSelect={saveImage}>Save as image</Item>
              <Item icon={<Download />} disabled={empty} onSelect={saveFile}>Save as file</Item>
              <Item icon={<FileUp />} onSelect={openFile}>Open a file</Item>
              <Divider />
              <Item icon={<Keyboard />} keys={["?"]} onSelect={onHelp}>Keyboard shortcuts</Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      {error && (
        <p role="alert" className="panel absolute top-full left-3 z-50 mt-1 flex max-w-80 gap-2 p-3 text-[13px]">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-(--hot)" />
          {error}
        </p>
      )}
    </>
  );
}

// The answer stays in sight whatever the panel shows.
function Verdict({ className = "" }: { className?: string }) {
  const { findings, run, readiness, openResults, playback } = useWorkspace();
  const { problem } = findings;
  const state = !run.summary ? "warm" : problem ? "hot" : "ok";
  const Sign = state === "ok" ? Check : state === "hot" ? TriangleAlert : CircleAlert;
  const text = !run.summary
    ? readiness.errorCount
      ? "Can't run yet"
      : "Nothing to run yet"
    : problem
      ? `Breaks at ${clock(problem.second)}`
      : "Keeps up";
  return (
    <button
      type="button"
      title="Show the results"
      onClick={() => {
        openResults();
        if (problem) playback.getState().seek(problem.second);
      }}
      className={`press flex h-8 max-w-full min-w-0 items-center gap-2 rounded-full bg-(--raised) pr-3.5 pl-3 text-[13px] font-medium shadow-(--edge) hover:bg-(--hover) ${className}`}>
      <Sign aria-hidden className="size-3.5 shrink-0" style={{ color: `var(--${state})` }} />
      <span className="truncate">{text}</span>
    </button>
  );
}

function ShareButton() {
  const { host } = useWorkspace();
  return (
    <Popover.Root>
      <Popover.Trigger aria-label="Share" className="press ml-1 flex h-8 items-center gap-2 rounded-lg bg-(--raised) px-3 text-[13px] font-medium shadow-(--edge) hover:bg-(--hover)">
        <Share2 className="size-3.5" />
        <span className="max-md:hidden">Share</span>
      </Popover.Trigger>
      <Popover.Portal container={host}>
        <Popover.Positioner align="end" sideOffset={8} className="z-50">
          <Popover.Popup className="panel pop w-64 origin-(--transform-origin) p-4 text-[13px] leading-4.5 outline-none">
            <Popover.Title className="font-semibold">Not in the preview</Popover.Title>
            <Popover.Description className="mt-1 text-muted-foreground">
              Share links need a saved project. This button works once the app
              moves to this design.
            </Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function TopBar({
  open,
  verdict,
  onFind,
  onHelp,
}: {
  // The panel is open.
  open: boolean;
  // Shown while the results aren't, so the answer is never said twice.
  verdict: boolean;
  onFind: () => void;
  onHelp: () => void;
}) {
  const [name, setName] = useState("Online shop");
  const { undo, redo, openResults } = useWorkspace();
  const canUndo = useTopologyTemporalStore((s) => s.pastStates.length > 0);
  const canRedo = useTopologyTemporalStore((s) => s.futureStates.length > 0);
  return (
    <header className="relative grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 px-2.5 max-md:grid-cols-[auto_1fr_auto] max-md:gap-1.5">
      <div className="flex min-w-0 items-center gap-1">
        <MainMenu onHelp={onHelp} />
        <input
          aria-label="Project name"
          value={name}
          maxLength={MAX_LABEL_LENGTH}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => !name.trim() && setName("Untitled")}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
          className="field-sizing-content max-w-60 min-w-12 truncate rounded-md bg-transparent px-1.5 py-1 text-sm font-semibold hover:bg-(--hover) max-md:hidden"
        />
        <h1 className="sr-only">{name}</h1>
        <span title="This is a design preview" className="rounded-md bg-(--track) px-1.5 text-[11px] leading-5 font-medium text-muted-foreground max-xl:hidden">
          Not saved
        </span>
        <span aria-hidden className="mx-1.5 h-4 w-px bg-border max-md:hidden" />
        <button type="button" aria-label="Undo" title="Undo (⌘Z)" disabled={!canUndo} onClick={undo} className={`${iconButton} max-md:hidden`}>
          <Undo2 />
        </button>
        <button type="button" aria-label="Redo" title="Redo (⇧⌘Z)" disabled={!canRedo} onClick={redo} className={`${iconButton} max-md:hidden`}>
          <Redo2 />
        </button>
      </div>
      {verdict ? <Verdict /> : <Verdict className="lg:hidden" />}
      <div className="col-start-3 flex items-center justify-end gap-1">
        <button type="button" aria-label="Find" title="Find something in the diagram (/)" onClick={onFind} className={iconButton}>
          <Search />
        </button>
        {!open && (
          <button
            type="button"
            onClick={openResults}
            className="press flex h-8 items-center gap-2 rounded-lg px-2.5 text-[13px] font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground max-lg:hidden">
            <PanelRight className="size-4" />
            Results
          </button>
        )}
        <ShareButton />
      </div>
    </header>
  );
}
