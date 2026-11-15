"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { markersForDirection } from "@/app/projects/[id]/_store/slices/edges-slice";
import type {
  AppEdge,
  AppNode,
} from "@/app/projects/[id]/_store/topology-store";
import {
  buildTemplate,
  templates,
  type Template,
} from "@/lib/catalog/templates";
import {
  buildProjectPreview,
  formatPreviewCounts,
} from "@/lib/project-preview";
import { useCreateProject } from "../_hooks/use-create-project";
import { ProjectPreviewSvg } from "./project-preview-svg";
import { useProjectsSearch } from "./projects-search";

function prepare(template: Template) {
  let next = 0;
  const built = buildTemplate(template, () => ++next, { x: 0, y: 0 });
  const nodes = built.nodes as AppNode[];
  const edges = built.edges.map((edge) => ({
    ...edge,
    ...markersForDirection("forward"),
  })) as AppEdge[];

  return {
    template,
    nodes,
    edges,
    preview: buildProjectPreview(nodes, edges),
  };
}

const prepared = templates.map(prepare);

export function TemplateSection() {
  const { pending, error, createFromTemplate } = useCreateProject();
  const { query } = useProjectsSearch();
  const [activeId, setActiveId] = useState<string | null>(null);

  const needle = query.trim().toLowerCase();
  const visible = prepared.filter(({ template }) =>
    [template.name, template.description, ...template.concepts].some((text) =>
      text.toLowerCase().includes(needle),
    ),
  );

  if (visible.length === 0) return null;

  function select(item: (typeof prepared)[number]) {
    setActiveId(item.template.id);
    createFromTemplate(item.template.name, item.nodes, item.edges);
  }

  return (
    <section aria-labelledby="templates-heading">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
        <h2
          id="templates-heading"
          className="text-lg font-semibold tracking-tight text-foreground">
          Start from a template
        </h2>
        <p className="text-[13px] text-muted-foreground">
          Each one is tuned to show a specific failure mode. Open it, run it,
          and follow the note on the canvas.
        </p>
      </div>

      <ul className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((item) => (
          <li key={item.template.id}>
            <button
              type="button"
              disabled={pending}
              onClick={() => select(item)}
              className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-border bg-card text-left transition-[transform,box-shadow,border-color] duration-200 ease-out outline-none hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-wait disabled:opacity-70 motion-reduce:hover:translate-y-0">
              <div
                className="relative aspect-video border-b border-border bg-muted/30"
                style={{
                  backgroundImage:
                    "radial-gradient(var(--canvas-dot) 1.5px, transparent 1.5px)",
                  backgroundSize: "24px 24px",
                }}>
                {item.preview && (
                  <div className="absolute inset-0 p-3">
                    <ProjectPreviewSvg preview={item.preview} />
                  </div>
                )}
                {pending && activeId === item.template.id && (
                  <div className="absolute inset-0 flex items-center justify-center bg-card/60">
                    <Loader2 size={20} className="animate-spin text-primary" />
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-1 px-5 py-4">
                <p className="text-[15px] font-semibold text-foreground">
                  {item.template.name}
                </p>
                <p className="text-xs text-pretty text-muted-foreground">
                  {item.template.description}
                </p>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {item.template.concepts.map((concept) => (
                    <li
                      key={concept}
                      className="rounded-md border border-border bg-muted/40 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                      {concept}
                    </li>
                  ))}
                </ul>
                <p className="mt-auto pt-3 text-xs text-muted-foreground tabular-nums">
                  {formatPreviewCounts(item.preview)}
                </p>
              </div>
            </button>
          </li>
        ))}
      </ul>

      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
