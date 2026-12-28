"use client";

import { useState } from "react";
import Link from "next/link";
import { Tabs } from "@base-ui/react/tabs";
import { ArrowRight } from "lucide-react";
import { primary } from "@/components/controls";
import { dots, Drawing } from "@/components/diagram-preview";
import { pictureOf } from "@/lib/catalog/example";
import { templates } from "@/lib/catalog/templates";

const systems = templates.map((template) => {
  return { template, preview: pictureOf(template.id) };
});

// Large names to run a pointer down, with the system they stand for beside them.
export function Systems({ signedIn }: { signedIn: boolean }) {
  const [picked, setPicked] = useState(templates[0].id);
  const hrefOf = (id: string) =>
    signedIn ? `/projects?example=${id}#examples` : `/design?example=${id}`;
  return (
    <Tabs.Root
      value={picked}
      onValueChange={setPicked}
      orientation="vertical"
      className="grid grid-cols-1 gap-x-14 gap-y-6 lg:grid-cols-[auto_minmax(0,1fr)]">
      <Tabs.List
        activateOnFocus
        aria-label="Systems"
        className="flex gap-5 overflow-x-auto [scrollbar-width:none] max-lg:-mx-5 max-lg:px-5 max-lg:py-1 lg:flex-col lg:gap-0">
        {systems.map(({ template }) => (
          <Tabs.Tab
            key={template.id}
            value={template.id}
            onPointerEnter={(event) => event.pointerType === "mouse" && setPicked(template.id)}
            className="shrink-0 rounded-md text-left text-xl font-semibold tracking-tight whitespace-nowrap text-muted-foreground/80 transition-colors duration-(--quick) hover:text-foreground data-active:text-foreground lg:py-1 lg:text-[27px] lg:leading-9">
            {template.name}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {systems.map(({ template, preview }) => (
        <Tabs.Panel
          key={template.id}
          value={template.id}
          className={`flex flex-col overflow-hidden rounded-2xl border outline-none ${dots}`}>
          <div className="grid min-h-0 flex-1 place-items-center px-4 py-6 sm:px-8 sm:py-8">
            <Drawing preview={preview} names="under" className="h-48 w-full sm:h-96" />
          </div>
          <div className="flex items-center justify-between gap-x-10 gap-y-4 border-t bg-card p-5 max-sm:flex-col max-sm:items-stretch">
            <div className="min-w-0 text-sm leading-5.5 text-pretty">
              <p className="text-base font-semibold">{template.description}</p>
              <p className="text-muted-foreground">
                <span className="font-medium text-primary">Find out:</span> {template.tries[0].asks}
              </p>
            </div>
            <Link href={hrefOf(template.id)} className={`${primary} shrink-0`}>
              Use this system
              <ArrowRight />
            </Link>
          </div>
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}
