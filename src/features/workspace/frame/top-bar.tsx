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
  LogIn,
  Maximize,
  Search,
  Share2,
  AlignStartVertical,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { quiet, secondary } from "@/components/buttons";
import { CheckItem, Divider, Item, popup } from "@/components/menu";
import { ThemeButton, ThemeItem } from "@/components/theme-button";
import { UserMenu, type AppUser } from "@/features/auth/components/user-menu";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { RunButton } from "@/features/run/components/run-button";
import type { SavePlace } from "../autosave/place";
import { useDiagramFiles, type DiagramFiles } from "@/features/canvas/export/use-diagram-files";
import { ExportDialog } from "@/features/canvas/export/export-dialog";
import { ProjectName } from "./project-name";
import { SaveStatus } from "./save-status";

const SIGN_IN = "/sign-in?redirect=%2Fdesign";
const notice =
  "panel absolute top-full left-3 z-50 mt-1 flex max-w-80 gap-2 p-3 text-sm";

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
        <Menu.Trigger aria-label="Project menu" title="Project menu" className="press relative grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground after:absolute after:-inset-y-2 after:-right-2 after:left-0 hover:bg-(--hover) hover:text-foreground data-popup-open:bg-(--hover) data-popup-open:text-foreground">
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
              <Item icon={<Maximize />} disabled={empty} keys={["Shift", "1"]} onSelect={showAll}>Show everything</Item>
              <Item icon={<AlignStartVertical />} disabled={empty} onSelect={tidy}>Tidy up</Item>
              <CheckItem checked={showMiniMap} onChange={toggleMiniMap}>Small map</CheckItem>
              <CheckItem checked={snapToGrid} onChange={toggleSnapToGrid}>Snap to grid</CheckItem>
              <Divider />
              <div className="sm:hidden">
                <Item icon={<Download />} disabled={empty} onSelect={files.openExport}>Export</Item>
              </div>
              <Item icon={<FileUp />} onSelect={files.openFile}>Open a file</Item>
              <div className="pointer-coarse:hidden">
                <Divider />
                <Item icon={<Keyboard />} keys={["?"]} onSelect={() => openPanel("shortcuts")}>Keyboard shortcuts</Item>
              </div>
              <div className="sm:hidden">
                <Divider />
                <ThemeItem />
                {guest && (
                  <>
                    <Divider />
                    <Item icon={<LogIn />} onSelect={() => router.push(SIGN_IN)}>Sign in</Item>
                  </>
                )}
              </div>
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
    <header className="relative flex h-14 shrink-0 items-center justify-between gap-1.5 border-b px-3 sm:gap-6">
      <div className="flex min-w-0 items-center gap-1.5">
        <Brand words="never" />
        <span aria-hidden className="h-6 w-px shrink-0 bg-border max-sm:hidden" />
        {/* The name, and right below it whether it is safe. */}
        <div className="min-w-0 sm:pl-1.5">
          <div className="flex h-6 items-center">
            {user && (
              <span className="flex shrink-0 items-center text-sm text-muted-foreground max-md:hidden">
                <NextLink href="/projects" className="rounded-md px-1.5 leading-6 hover:bg-(--hover) hover:text-foreground">
                  Projects
                </NextLink>
                <span aria-hidden className="text-(--line)">/</span>
              </span>
            )}
            <ProjectName place={place} initialName={name} onRename={onRename} />
            <ProjectMenu files={files} guest={!user} />
          </div>
          <div className="flex h-4 items-center">
            <SaveStatus place={place} initialVersion={initialVersion} />
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button type="button" aria-label="Export" title="Save it as a picture or a file" disabled={empty} onClick={files.openExport} className={`${quiet} disabled:opacity-40 max-sm:hidden`}>
          <Download />
          <span className="max-lg:hidden">Export</span>
        </button>
        <button type="button" aria-label="Share" title="Share it with a link" onClick={() => openPanel("share")} className={quiet}>
          <Share2 />
          <span className="max-lg:hidden">Share</span>
        </button>
        <span className="ml-1 flex"><RunButton /></span>
        <span aria-hidden className="mx-2 h-6 w-px bg-border max-sm:hidden" />
        <ThemeButton className="max-sm:hidden" />
        {user ? (
          <span className="ml-1 flex"><UserMenu user={user} /></span>
        ) : (
          <NextLink href={SIGN_IN} className={`${secondary} shrink-0 max-sm:hidden`}>Sign in</NextLink>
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
