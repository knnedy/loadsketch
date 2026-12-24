"use client";

import Link from "next/link";
import { categories, type CategoryDef } from "@/lib/catalog/components";
import { kindOf } from "@/lib/topology/kinds";
import type { ProjectPreview } from "@/lib/topology/preview";
import { ProjectActions } from "./project-actions";
import { ProjectPreviewSvg } from "./project-preview-svg";
import { RelativeTime } from "@/components/relative-time";

interface ContinueCardProps {
  id: string;
  name: string;
  updatedAt: Date;
  preview: ProjectPreview | null;
}

// One legend entry per category family used in the diagram, coloured by the
// first category of that family that appears.
function legendFor(preview: ProjectPreview | null) {
  const seen = new Map<string, Pick<CategoryDef, "family" | "category">>();
  for (const node of preview?.nodes ?? []) {
    if (!node.category) continue;
    const def = categories.find((c) => c.category === node.category);
    if (def && !seen.has(def.family)) {
      seen.set(def.family, { family: def.family, category: def.category });
    }
  }
  return [...seen.values()];
}

const plural = (count: number, word: string) =>
  count === 1 ? word : `${word}s`;

export function ContinueCard({
  id,
  name,
  updatedAt,
  preview,
}: ContinueCardProps) {
  const legend = legendFor(preview);
  const components = preview?.componentCount ?? 0;
  const connections = preview?.connectionCount ?? 0;

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-border bg-card transition-[border-color,box-shadow] duration-200 hover:border-foreground/25 hover:shadow-lg">
      <Link
        href={`/projects/${id}`}
        className="flex flex-col outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-inset md:flex-row">
        <div
          className="relative aspect-16/10 border-b border-border bg-muted/30 md:aspect-auto md:min-h-72 md:flex-[1.6] md:border-r md:border-b-0"
          style={{
            backgroundImage:
              "radial-gradient(var(--line) 1.5px, transparent 1.5px)",
            backgroundSize: "24px 24px",
          }}>
          {preview ? (
            <div className="absolute inset-0 p-6 md:p-8">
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

        <div className="flex flex-col justify-between gap-6 p-7 md:flex-1">
          <div>
            <p className="truncate pr-10 text-2xl font-semibold tracking-tight text-foreground">
              {name}
            </p>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Edited <RelativeTime date={updatedAt} />
            </p>

            <div className="mt-6 flex gap-8 font-mono">
              <div>
                <div className="text-2xl font-medium text-foreground tabular-nums">
                  {components}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {plural(components, "component")}
                </div>
              </div>
              <div>
                <div className="text-2xl font-medium text-foreground tabular-nums">
                  {connections}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {plural(connections, "connection")}
                </div>
              </div>
            </div>

            {legend.length > 0 && (
              <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                {legend.map((item) => (
                  <li
                    key={item.family}
                    className="flex items-center gap-1.5 capitalize">
                    <span
                      data-kind={kindOf(item.category)}
                      className="size-2 rounded-xs bg-(--tint-line)"
                    />
                    {item.family}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <span className="inline-flex h-9 w-fit items-center rounded-lg bg-primary px-4 text-[13px] font-semibold text-primary-foreground transition-opacity group-hover:opacity-90">
            Open project →
          </span>
        </div>
      </Link>

      <div className="absolute top-4 right-4">
        <ProjectActions id={id} name={name} />
      </div>
    </div>
  );
}
