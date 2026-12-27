"use client";

import { ArrowRight } from "lucide-react";
import { Drawing } from "@/components/diagram-preview";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { pictureOf } from "@/lib/catalog/example";
import { templates } from "@/lib/catalog/templates";

// Compact ones, so their logos are large enough to know.
const starters = ["saas-starter", "ai-assistant", "resilient-api"].map((id) => ({
  template: templates.find((item) => item.id === id)!,
  preview: pictureOf(id),
}));

// The bar at the bottom adds components, so this offers the other way to start.
export function EmptyCanvas() {
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const browsing = useTopologyStore((s) => s.library !== null);
  const readOnly = useTopologyStore((s) => s.readOnly);
  const { addTemplate } = useDiagram();
  if (readOnly) {
    return (
      <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted-foreground">
        There is nothing on this diagram yet.
      </p>
    );
  }
  if (browsing) return null;
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center px-4 pt-4 pb-20">
      <div className="pointer-events-auto w-full max-w-250 text-center">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-4xl">What are you designing?</h2>
        <p className="mx-auto mt-2 w-fit bg-(--canvas) px-2 text-sm text-pretty text-muted-foreground">
          Add your first component below, or start from one of these and change it.
        </p>
        <ul className="mt-6 grid gap-2 sm:mt-9 sm:grid-cols-3 sm:gap-4">
          {starters.map(({ template, preview }) => (
            <li key={template.id} className="flex">
              <button
                type="button"
                onClick={() => addTemplate(template)}
                className="group press flex w-full overflow-hidden rounded-2xl border bg-card text-left shadow-xs hover:border-(--line) max-sm:items-center sm:flex-col">
                <span className="block bg-(--well) p-2 max-sm:h-20 max-sm:w-32 max-sm:shrink-0 max-sm:border-r sm:h-52 sm:w-full sm:border-b sm:p-4">
                  <Drawing preview={preview} tight className="size-full" />
                </span>
                <span className="block min-w-0 px-3 sm:px-4 sm:py-3">
                  <span className="block truncate text-sm font-semibold">{template.name}</span>
                  <span className="mt-0.5 block text-[13px] leading-4.5 text-pretty text-muted-foreground max-sm:line-clamp-2">
                    {template.description}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => openLibrary({ tab: "templates" })}
          className="press mx-auto mt-4 flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-primary hover:underline">
          All examples
          <ArrowRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
