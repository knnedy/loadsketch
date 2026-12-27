"use client";

import { ArrowRight } from "lucide-react";
import { DiagramPreview } from "@/components/diagram-preview";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { pictureOf } from "@/lib/catalog/example";
import { templates } from "@/lib/catalog/templates";

const starters = ["saas-starter", "url-shortener", "chat-app"].map((id) => ({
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
      <div className="pointer-events-auto w-full max-w-170 text-center">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-4xl">What are you designing?</h2>
        <p className="mx-auto mt-2 w-fit bg-(--canvas) px-2 text-sm text-pretty text-muted-foreground">
          Add your first component below, or start from one of these and change it.
        </p>
        <ul className="mt-6 grid grid-cols-3 gap-2 sm:mt-8 sm:gap-4">
          {starters.map(({ template, preview }) => (
            <li key={template.id}>
              <button
                type="button"
                onClick={() => addTemplate(template)}
                className="group press w-full overflow-hidden rounded-xl border bg-card text-left hover:border-(--line)">
                <DiagramPreview preview={preview} />
                <span className="block truncate border-t px-2.5 py-2 text-xs font-medium sm:px-3.5 sm:py-2.5 sm:text-[13px]">
                  {template.name}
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
