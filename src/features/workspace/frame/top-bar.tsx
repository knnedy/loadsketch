"use client";

import { useState } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { Menu } from "@base-ui/react/menu";
import { useTheme } from "next-themes";
import {
  ChevronDown,
  CircleAlert,
  Download,
  FileUp,
  History,
  ImageDown,
  Keyboard,
  LoaderCircle,
  LayoutGrid,
  LayoutTemplate,
  Maximize,
  Redo2,
  Search,
  Share2,
  Undo2,
  Wand2,
  Waypoints,
} from "lucide-react";
import { CheckItem, Divider, Item, keyText, popup } from "@/components/menu";
import { UserMenu, type AppUser } from "@/features/auth/components/user-menu";
import { useDiagram } from "@/features/diagram/diagram-actions";
import {
  useTopologyStore,
  useTopologyTemporalStore,
} from "@/features/diagram/store/topology-provider";
import { useDiagramFiles } from "../hooks/use-diagram-files";
import { ProjectName } from "./project-name";
import { SaveStatus } from "./save-status";

const iconButton =
  "press grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4";

const notice =
  "panel absolute top-full left-3 z-50 mt-1 flex max-w-80 gap-2 p-3 text-[13px]";

function MainMenu() {
  const router = useRouter();
  const { tidy, showAll } = useDiagram();
  const [error, setError] = useState<string | null>(null);
  const { saving, saveImage, saveFile, openFile } = useDiagramFiles(setError);
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  const openPanel = useTopologyStore((s) => s.openPanel);
  const showMiniMap = useTopologyStore((s) => s.showMiniMap);
  const toggleMiniMap = useTopologyStore((s) => s.toggleMiniMap);
  const snapToGrid = useTopologyStore((s) => s.snapToGrid);
  const toggleSnapToGrid = useTopologyStore((s) => s.toggleSnapToGrid);
  return (
    <>
      <Menu.Root onOpenChange={() => setError(null)}>
        <Menu.Trigger aria-label="Menu" className="press flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 hover:bg-(--hover) data-popup-open:bg-(--hover)">
          <Waypoints className="size-5 text-primary" />
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner align="start" sideOffset={6} className="z-50 outline-none">
            <Menu.Popup className={popup}>
              <Item icon={<LayoutGrid />} onSelect={() => router.push("/projects")}>All projects</Item>
              <Item icon={<History />} onSelect={() => openPanel("history")}>Version history</Item>
              <Item icon={<LayoutTemplate />} disabled={empty} onSelect={() => openPanel("save-template")}>Save as template</Item>
              <Divider />
              <Item icon={<Search />} disabled={empty} keys={["/"]} onSelect={() => openPanel("search")}>Find in the diagram</Item>
              <Item icon={<Maximize />} disabled={empty} keys={["mod", "0"]} onSelect={showAll}>Show everything</Item>
              <Item icon={<Wand2 />} disabled={empty} onSelect={tidy}>Tidy up</Item>
              <CheckItem checked={showMiniMap} onChange={toggleMiniMap}>Small map</CheckItem>
              <CheckItem checked={snapToGrid} onChange={toggleSnapToGrid}>Snap to grid</CheckItem>
              <CheckItem checked={dark} onChange={() => setTheme(dark ? "light" : "dark")}>Dark colours</CheckItem>
              <Divider />
              <Item icon={<ImageDown />} disabled={empty} onSelect={saveImage}>Save as image</Item>
              <Item icon={<Download />} disabled={empty} onSelect={saveFile}>Save as file</Item>
              <Item icon={<FileUp />} onSelect={openFile}>Open a file</Item>
              <Divider />
              <Item icon={<Keyboard />} keys={["?"]} onSelect={() => openPanel("shortcuts")}>Keyboard shortcuts</Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      {saving && (
        <p role="status" className={`${notice} text-muted-foreground`}>
          <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin motion-reduce:animate-none" />
          Making the image. A large diagram takes a while.
        </p>
      )}
      {error && (
        <p role="alert" className={notice}>
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-(--hot)" />
          {error}
        </p>
      )}
    </>
  );
}

export function TopBar({
  projectId,
  projectName,
  initialVersion,
  user,
}: {
  projectId: string;
  projectName: string;
  initialVersion: number;
  user: AppUser;
}) {
  const { undo, redo } = useDiagram();
  const openPanel = useTopologyStore((s) => s.openPanel);
  const canUndo = useTopologyTemporalStore((s) => s.pastStates.length > 0);
  const canRedo = useTopologyTemporalStore((s) => s.futureStates.length > 0);
  return (
    <header className="relative flex h-13 shrink-0 items-center justify-between gap-3 border-b pr-3 pl-3.5">
      <div className="flex min-w-0 items-center gap-1">
        <MainMenu />
        <span className="flex items-center gap-1 text-sm text-muted-foreground max-md:hidden">
          <NextLink href="/projects" className="rounded-md px-1.5 py-1 hover:text-foreground">
            Projects
          </NextLink>
          <span aria-hidden className="text-(--line)">/</span>
        </span>
        <ProjectName projectId={projectId} initialName={projectName} />
        <SaveStatus projectId={projectId} initialVersion={initialVersion} />
        <span aria-hidden className="mx-1.5 h-5 w-px shrink-0 bg-border max-md:hidden" />
        <button type="button" aria-label="Undo" title={`Undo (${keyText("mod", "Z")})`} disabled={!canUndo} onClick={undo} className={`${iconButton} max-md:hidden`}>
          <Undo2 />
        </button>
        <button type="button" aria-label="Redo" title={`Redo (${keyText("mod", "Shift", "Z")})`} disabled={!canRedo} onClick={redo} className={`${iconButton} max-md:hidden`}>
          <Redo2 />
        </button>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <button type="button" aria-label="Share" onClick={() => openPanel("share")} className="press flex h-9 items-center gap-2 rounded-lg border bg-(--raised) px-3 text-[13px] font-medium hover:bg-(--hover)">
          <Share2 className="size-3.5" />
          <span className="max-md:hidden">Share</span>
        </button>
        <UserMenu user={user} />
      </div>
    </header>
  );
}
