"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Tabs } from "@base-ui/react/tabs";
import { LoaderCircle } from "lucide-react";
import { primary } from "@/components/controls";
import { dots, Drawing } from "@/components/diagram-preview";
import { Logo } from "@/components/logo";
import {
  buildTemplate,
  firstTask,
  templates,
  type Template,
} from "@/lib/catalog/templates";
import { markersForDirection } from "@/lib/topology/markers";
import { buildProjectPreview, logosOf } from "@/lib/topology/preview";
import type { AppEdge, AppNode } from "@/lib/topology/types";
import { useCreateProject } from "../hooks/use-create-project";

function prepare(template: Template) {
  let next = 0;
  const built = buildTemplate(template, () => ++next, { x: 0, y: 0 });
  const nodes = built.nodes as AppNode[];
  const edges = built.edges.map((edge) => ({
    ...edge,
    ...markersForDirection("forward"),
  })) as AppEdge[];
  const preview = buildProjectPreview(nodes, edges, { named: true })!;
  return { template, nodes, edges, preview, logos: logosOf(preview, 4) };
}

const examples = templates.map(prepare);

// A list to pick from beside one large picture, so they can be compared quickly.
export function Examples() {
  const { pending, error, createFromTemplate } = useCreateProject();
  // The home page links to one of these.
  const wanted = useSearchParams().get("example");
  const [picked, setPicked] = useState(
    () => (examples.find(({ template }) => template.id === wanted) ?? examples[0]).template.id,
  );
  return (
    <section aria-labelledby="examples">
      <h2 id="examples" className="scroll-mt-20 text-xl font-semibold tracking-tight">
        Start from an example
      </h2>
      <p className="mt-1 text-[13px] text-muted-foreground">
        Open one, run it, and change whatever you like.
      </p>
      <Tabs.Root
        value={picked}
        onValueChange={setPicked}
        orientation="vertical"
        className="mt-5 grid grid-cols-1 overflow-hidden rounded-2xl border bg-card lg:grid-cols-[272px_minmax(0,1fr)]">
        <Tabs.List
          activateOnFocus
          aria-label="Examples"
          className="flex gap-1 overflow-x-auto p-2 [scrollbar-width:none] max-lg:border-b lg:flex-col lg:border-r">
          {examples.map(({ template, logos }) => (
            <Tabs.Tab
              key={template.id}
              value={template.id}
              className="press flex h-10 shrink-0 items-center justify-between gap-3 rounded-lg px-3 text-[13px] font-medium whitespace-nowrap text-muted-foreground -outline-offset-2! hover:text-foreground data-active:bg-(--hover) data-active:text-foreground">
              {template.name}
              <span className="flex gap-1.5 max-lg:hidden">
                {logos.map((icon) => (
                  <Logo key={icon} icon={icon} size={15} />
                ))}
              </span>
            </Tabs.Tab>
          ))}
        </Tabs.List>
        {examples.map(({ template, nodes, edges, preview }) => (
          <Tabs.Panel key={template.id} value={template.id} className="flex flex-col outline-none">
            <div className={`grid flex-1 place-items-center px-5 py-6 sm:px-8 ${dots}`}>
              <Drawing preview={preview} names="under" className="h-52 w-full sm:h-88" />
            </div>
            <div className="flex items-center justify-between gap-x-8 gap-y-4 border-t p-4 max-sm:flex-col max-sm:items-stretch sm:px-5">
              <div className="min-w-0 text-[13px] leading-5 text-pretty sm:min-h-15">
                <p className="font-semibold">{template.description}</p>
                <p className="mt-0.5 text-muted-foreground">
                  <span className="font-medium text-primary">Try this:</span> {firstTask(template)}
                </p>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() => createFromTemplate(template.name, nodes, edges)}
                className={`${primary} shrink-0 disabled:cursor-wait disabled:opacity-70`}>
                {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" />}
                Use this example
              </button>
            </div>
          </Tabs.Panel>
        ))}
      </Tabs.Root>
      {error && (
        <p role="alert" className="mt-3 text-[13px] text-(--hot)">{error}</p>
      )}
    </section>
  );
}
