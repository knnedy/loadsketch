"use client";

import Link from "next/link";
import {
  formatPreviewCounts,
  type ProjectPreview,
} from "@/lib/topology/preview";
import { cn } from "@/lib/utils";
import { ProjectActions } from "./project-actions";
import { ProjectPreviewSvg } from "./project-preview-svg";
import { RelativeTime } from "@/components/relative-time";

const COLUMNS =
  "grid-cols-[7rem_minmax(0,1fr)] sm:grid-cols-[7rem_minmax(0,1fr)_9rem_14rem]";

export function ProjectRowHeader() {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "hidden gap-4 pr-14 pb-2 pl-[calc(0.5rem+1px)] font-mono text-[11px] tracking-widest text-muted-foreground uppercase sm:grid",
        COLUMNS,
      )}>
      <span />
      <span>Name</span>
      <span>Edited</span>
      <span>Size</span>
    </div>
  );
}

export function ProjectRow({
  id,
  name,
  updatedAt,
  preview,
}: {
  id: string;
  name: string;
  updatedAt: Date;
  preview: ProjectPreview | null;
}) {
  const counts = formatPreviewCounts(preview);

  return (
    <div className="group relative rounded-xl border border-border bg-card transition-[border-color,background-color] duration-150 hover:border-foreground/25 hover:bg-accent/30">
      <Link
        href={`/projects/${id}`}
        className={cn(
          "grid items-center gap-4 rounded-xl p-2 pr-14 outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-inset",
          COLUMNS,
        )}>
        <div
          className="relative aspect-16/10 overflow-hidden rounded-lg border border-border bg-muted/30"
          style={{
            backgroundImage:
              "radial-gradient(var(--canvas-dot) 1px, transparent 1px)",
            backgroundSize: "12px 12px",
          }}>
          {preview && (
            <div className="absolute inset-0 p-1.5">
              <ProjectPreviewSvg preview={preview} />
            </div>
          )}
        </div>

        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {name}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground sm:hidden">
            Edited <RelativeTime date={updatedAt} /> · {counts}
          </p>
        </div>

        <p className="hidden text-[13px] text-muted-foreground sm:block">
          <RelativeTime date={updatedAt} />
        </p>
        <p className="hidden truncate text-[13px] text-muted-foreground tabular-nums sm:block">
          {counts}
        </p>
      </Link>

      <div className="absolute top-1/2 right-3 -translate-y-1/2">
        <ProjectActions
          id={id}
          name={name}
          className="sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100"
        />
      </div>
    </div>
  );
}
