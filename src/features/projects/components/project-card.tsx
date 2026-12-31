import Link from "next/link";
import { DiagramPreview } from "@/components/diagram-preview";
import { RelativeTime } from "@/components/relative-time";
import {
  formatPreviewCounts,
  type ProjectPreview,
} from "@/lib/topology/preview";
import { ProjectActions } from "./project-actions";

export interface ProjectItem {
  id: string;
  name: string;
  updatedAt: Date;
  preview: ProjectPreview | null;
}

const countOf = (count: number) => `${count} component${count === 1 ? "" : "s"}`;

export function ProjectCard({ id, name, updatedAt, preview }: ProjectItem) {
  return (
    <div className="group relative rounded-2xl border bg-card transition-[border-color,box-shadow] duration-(--quick) hover:border-(--line) hover:shadow-high">
      <Link href={`/projects/${id}`} className="block rounded-2xl">
        <DiagramPreview preview={preview} className="rounded-t-[19px] border-b" />
        <span className="block py-3.5 pr-14 pl-4">
          <span className="block truncate text-base font-semibold tracking-tight">{name}</span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            Edited <RelativeTime date={updatedAt} />
            {preview && ` · ${countOf(preview.componentCount)}`}
          </span>
        </span>
      </Link>
      <ProjectActions id={id} name={name} preview={preview} className="absolute right-3 bottom-3.5" />
    </div>
  );
}

export function ProjectRow({ id, name, updatedAt, preview }: ProjectItem) {
  return (
    <div className="group relative">
      <Link
        href={`/projects/${id}`}
        className="flex items-center gap-4 py-2.5 pr-14 pl-3 -outline-offset-2! hover:bg-(--hover)">
        <DiagramPreview preview={preview} className="w-24 shrink-0 rounded-lg border" />
        <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
          <span className="block min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
          <span className="block truncate text-xs text-muted-foreground sm:w-52">
            {formatPreviewCounts(preview)}
          </span>
          <span className="block truncate text-xs text-muted-foreground sm:w-32">
            Edited <RelativeTime date={updatedAt} />
          </span>
        </span>
      </Link>
      <ProjectActions id={id} name={name} preview={preview} className="absolute top-1/2 right-3 -translate-y-1/2" />
    </div>
  );
}
