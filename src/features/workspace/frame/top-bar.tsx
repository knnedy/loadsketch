"use client";

import { useState } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { Menu } from "@base-ui/react/menu";
import {
  ChevronDown,
  CircleAlert,
  Download,
  FilePlus,
  FileUp,
  History,
  Keyboard,
  LayoutGrid,
  LayoutTemplate,
  Maximize,
  Search,
  Share2,
  AlignStartVertical,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { secondary } from "@/components/buttons";
import { CheckItem, Divider, Item, popup } from "@/components/menu";
import { ThemeButton, ThemeChoices } from "@/components/theme-button";
import { UserMenu, type AppUser } from "@/features/auth/components/user-menu";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { RunButton } from "@/features/run/components/run-button";
import type { SavePlace } from "../autosave/place";
import { useDiagramFiles, type DiagramFiles } from "@/features/canvas/export/use-diagram-files";
import { ExportDialog } from "@/features/canvas/export/export-dialog";
import { ProjectName } from "./project-name";
import { SaveStatus } from "./save-status";

const notice =
  "panel absolute top-full left-3 z-50 mt-1 flex max-w-80 gap-2 p-3 text-[13px]";

function ProjectMenu({ files, guest }: { files: DiagramFiles; guest: boolean }) {
  const router = useRouter();
  const { tidy, showAll } = useDiagram();
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  const openPanel = useTopologyStore((s) => s.openPanel);
  const showMiniMap = useTopologyStore((s) => s.showMiniMap);
  const toggleMiniMap = useTopologyStore((s) => s.toggleMiniMap);
  const snapToGrid = useTopologyStore((s) => s.snapToGrid);
  const toggleSnapToGrid = useTopologyStore((s) => s.toggleSnapToGrid);
  return (
    <>
      <Menu.Root>
        <Menu.Trigger aria-label="Project menu" className="press grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground data-popup-open:bg-(--hover)">
          <ChevronDown className="size-4" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner align="start" sideOffset={6} className="z-50 outline-none">
            <Menu.Popup className={popup}>
              {guest ? (
                // The time makes each one a new address, so it always starts.
                <Item icon={<FilePlus />} onSelect={() => router.push(`/design?new=${Date.now()}`)}>New design</Item>
              ) : (
                // Wider screens have the link beside the name.
                <div className="md:hidden">
                  <Item icon={<LayoutGrid />} onSelect={() => router.push("/projects")}>All projects</Item>
                </div>
              )}
              <Item icon={<History />} onSelect={() => openPanel("history")}>Version history</Item>
              <Item icon={<LayoutTemplate />} disabled={empty} onSelect={() => openPanel("save-template")}>Save as a template</Item>
              <Divider />
              <Item icon={<Search />} disabled={empty} keys={["/"]} onSelect={() => openPanel("search")}>Find in the diagram</Item>
              <Item icon={<Maximize />} disabled={empty} keys={["mod", "0"]} onSelect={showAll}>Show everything</Item>
              <Item icon={<AlignStartVertical />} disabled={empty} onSelect={tidy}>Tidy up</Item>
              <CheckItem checked={showMiniMap} onChange={toggleMiniMap}>Small map</CheckItem>
              <CheckItem checked={snapToGrid} onChange={toggleSnapToGrid}>Snap to grid</CheckItem>
              <Divider />
              <div className="sm:hidden">
                <Item icon={<Download />} disabled={empty} onSelect={files.openExport}>Export</Item>
              </div>
              <Item icon={<FileUp />} onSelect={files.openFile}>Open a file</Item>
              <Divider />
              <Item icon={<Keyboard />} keys={["?"]} onSelect={() => openPanel("shortcuts")}>Keyboard shortcuts</Item>
              {guest && (
                <div className="sm:hidden">
                  <Divider />
                  <ThemeChoices />
                </div>
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </>
  );
}

export function TopBar({
  place,
  name,
  onRename,
  initialVersion,
  user,
}: {
  place: SavePlace;
  name: string;
  onRename: (name: string) => void;
  initialVersion: number;
  // Missing for someone without an account.
  user?: AppUser;
}) {
  const openPanel = useTopologyStore((s) => s.openPanel);
  const [error, setError] = useState<string | null>(null);
  const files = useDiagramFiles(name, setError);
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  return (
    <header className="relative flex h-13 shrink-0 items-center justify-between gap-3 border-b pr-3 pl-3.5">
      <div className="flex min-w-0 items-center gap-1">
        <Brand words="never" />
        {user && (
          <span className="flex items-center gap-1 text-sm text-muted-foreground max-md:hidden">
            <NextLink href="/projects" className="rounded-md px-1.5 py-1 hover:text-foreground">
              Projects
            </NextLink>
            <span aria-hidden className="text-(--line)">/</span>
          </span>
        )}
        <ProjectName place={place} initialName={name} onRename={onRename} />
        <ProjectMenu files={files} guest={!user} />
        <SaveStatus place={place} initialVersion={initialVersion} />
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <RunButton />
        <button type="button" aria-label="Export" disabled={empty} onClick={files.openExport} className={`${secondary} disabled:opacity-40 max-sm:hidden`}>
          <Download className="size-3.5!" />
          <span className="max-lg:hidden">Export</span>
        </button>
        <button type="button" aria-label="Share" onClick={() => openPanel("share")} className="press flex h-9 items-center gap-2 rounded-lg border bg-(--raised) px-3 text-[13px] font-medium hover:bg-(--hover)">
          <Share2 className="size-3.5" />
          <span className="max-lg:hidden">Share</span>
        </button>
        {user ? (
          <span className="ml-1 flex"><UserMenu user={user} /></span>
        ) : (
          <>
            <span className="max-sm:hidden"><ThemeButton /></span>
            <NextLink href="/sign-in?redirect=%2Fdesign" className={`${secondary} shrink-0`}>Sign in</NextLink>
          </>
        )}
      </div>
      <ExportDialog files={files} />
      {error && (
        <p role="alert" className={notice}>
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-(--hot)" />
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="press self-start font-medium text-primary">
            OK
          </button>
        </p>
      )}
    </header>
  );
}
