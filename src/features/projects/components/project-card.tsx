"use client";

import Link from "next/link";
import {
  formatPreviewCounts,
  type ProjectPreview,
} from "@/lib/topology/preview";
import { ProjectActions } from "./project-actions";
import { ProjectPreviewSvg } from "./project-preview-svg";
import { RelativeTime } from "@/components/relative-time";

interface ProjectCardProps {
  id: string;
  name: string;
  updatedAt: Date;
  preview: ProjectPreview | null;
}

export function ProjectCard({
  id,
  name,
  updatedAt,
  preview,
}: ProjectCardProps) {
  return (
    <div className="group relative h-full overflow-hidden rounded-2xl border border-border bg-card transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-lg motion-reduce:hover:translate-y-0">
      <Link
        href={`/projects/${id}`}
        className="flex h-full flex-col outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-inset">
        <div
          className="relative aspect-16/10 border-b border-border bg-muted/30"
          style={{
            backgroundImage:
              "radial-gradient(var(--canvas-dot) 1.5px, transparent 1.5px)",
            backgroundSize: "24px 24px",
          }}>
          {preview ? (
            <div className="absolute inset-0 p-4">
              <ProjectPreviewSvg preview={preview} />
            </div>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="flex h-11 w-28 items-center justify-center rounded-lg border border-dashed border-muted-foreground/40 text-xs text-muted-foreground">
                Empty canvas
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1 px-5 py-4">
          <p className="truncate text-[15px] font-semibold text-foreground">
            {name}
          </p>
          <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className="truncate">
              Edited <RelativeTime date={updatedAt} />
            </span>
            <span className="shrink-0 tabular-nums">
              {formatPreviewCounts(preview)}
            </span>
          </div>
        </div>
      </Link>

      <div className="absolute top-3 right-3">
        <ProjectActions
          id={id}
          name={name}
          className="sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100"
        />
      </div>
    </div>
  );
}
