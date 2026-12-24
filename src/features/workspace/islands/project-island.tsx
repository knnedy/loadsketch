"use client";

import Link from "next/link";
import { FileMenu, MainMenu } from "./main-menu";
import { MenuTip, useMenuTip } from "./menu-tip";
import { ProjectName } from "./project-name";
import { SaveStatus } from "./save-status";

export function ProjectIsland({
  projectId,
  projectName,
  initialVersion,
}: {
  projectId: string;
  projectName: string;
  initialVersion: number;
}) {
  const { visible, dismiss } = useMenuTip();

  return (
    <div className="absolute top-4 left-4 z-20 flex h-10 items-center gap-2 rounded-2xl border border-border bg-card/95 px-1.5 shadow-lg backdrop-blur-sm">
      <div className="relative">
        <MainMenu
          showTooltip={!visible}
          onOpenChange={(open) => {
            if (open) dismiss();
          }}
        />
        {visible && <MenuTip onDismiss={dismiss} />}
      </div>
      <Link
        href="/projects"
        className="shrink-0 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:text-foreground">
        Projects
      </Link>
      <span aria-hidden className="text-sm text-muted-foreground/50">
        /
      </span>
      <ProjectName projectId={projectId} initialName={projectName} />
      <SaveStatus projectId={projectId} initialVersion={initialVersion} />
      <FileMenu />
    </div>
  );
}
