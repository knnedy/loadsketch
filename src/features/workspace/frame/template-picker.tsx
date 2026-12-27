"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { DiagramPreview } from "@/components/diagram-preview";
import { Scroll } from "@/components/scroll";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { pictureOf } from "@/lib/catalog/example";
import { templates } from "@/lib/catalog/templates";
import type { TemplateSummary } from "../actions/template-actions";
import { OwnTemplates } from "./own-templates";

export function TemplatePicker({
  userTemplates,
  onClose,
}: {
  userTemplates?: TemplateSummary[];
  onClose: () => void;
}) {
  const { addTemplate } = useDiagram();
  const [cards] = useState(() =>
    templates.map((template) => ({ template, picture: pictureOf(template.id) })),
  );
  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b pr-2.5 pl-4.5">
        <h2 className="text-[15px] font-semibold">Templates</h2>
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground max-sm:invisible">
          A template goes beside what is already there.
        </p>
        <button
          type="button"
          aria-label="Close"
          title="Close (Esc)"
          onClick={onClose}
          className="press grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          <X className="size-4" />
        </button>
      </header>
      <Scroll className="flex-1">
        <div className="space-y-4 p-4">
          {userTemplates && <OwnTemplates templates={userTemplates} />}
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map(({ template, picture }) => (
              <li key={template.id} className="flex">
                <button
                  type="button"
                  onClick={() => {
                    addTemplate(template);
                    onClose();
                  }}
                  className="press flex w-full flex-col overflow-hidden rounded-xl border bg-(--raised) text-left hover:border-(--line)">
                  <DiagramPreview preview={picture} className="h-28 w-full border-b bg-(--canvas) p-2.5" />
                  <span className="block px-3 pt-2.5 pb-3">
                    <span className="block font-semibold">{template.name}</span>
                    <span className="mt-0.5 block text-xs leading-4.5 text-pretty text-muted-foreground">
                      {template.description}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Scroll>
    </>
  );
}
