"use client";

import { useState } from "react";
import Link from "next/link";
import { Tabs } from "@base-ui/react/tabs";
import { ArrowRight } from "lucide-react";
import { primary } from "@/components/controls";
import { dots, Drawing } from "@/components/diagram-preview";
import { Logo } from "@/components/logo";
import { pictureOf } from "@/lib/catalog/example";
import { firstTask, templates } from "@/lib/catalog/templates";
import { logosOf } from "@/lib/topology/preview";

const systems = templates.map((template) => {
  const preview = pictureOf(template.id);
  return { template, preview, logos: logosOf(preview, 6) };
});

// Large names to run a pointer down, with the system they stand for beside them.
export function Systems({ signedIn }: { signedIn: boolean }) {
  const [picked, setPicked] = useState(templates[0].id);
  const hrefOf = (id: string) => {
    const there = `/projects?example=${id}#examples`;
    return signedIn ? there : `/sign-up?redirect=${encodeURIComponent(there)}`;
  };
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
            className="shrink-0 rounded-md text-left text-xl font-semibold tracking-tight whitespace-nowrap text-muted-foreground/80 transition-colors duration-150 hover:text-foreground data-active:text-foreground lg:py-1 lg:text-[27px] lg:leading-9">
            {template.name}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {systems.map(({ template, preview, logos }) => (
        <Tabs.Panel
          key={template.id}
          value={template.id}
          className={`flex flex-col overflow-hidden rounded-2xl border outline-none ${dots}`}>
          <div className="grid min-h-0 flex-1 place-items-center px-5 py-8 sm:px-8">
            <Drawing preview={preview} names="under" className="h-56 w-full sm:h-80" />
          </div>
          <div className="flex items-end justify-between gap-x-10 gap-y-4 border-t bg-card p-5 max-sm:flex-col max-sm:items-stretch">
            <div className="min-w-0 text-sm leading-5.5 text-pretty">
              <div className="mb-2.5 flex h-5 gap-3">
                {logos.map((icon) => (
                  <Logo key={icon} icon={icon} size={20} />
                ))}
              </div>
              <p className="font-semibold">{template.description}</p>
              <p className="text-muted-foreground sm:min-h-11">
                <span className="font-medium text-primary">Try this:</span> {firstTask(template)}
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
