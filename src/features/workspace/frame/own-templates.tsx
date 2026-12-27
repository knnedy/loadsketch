"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { secondary } from "@/components/buttons";
import { Problem } from "@/components/window";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import {
  deleteTemplate,
  getTemplate,
  type TemplateSummary,
} from "../actions/template-actions";
import { describeTemplateError } from "../panels/save-template-dialog";
import { cards, shelf, TemplateCard } from "./template-card";

// The templates a person saved, above the built-in ones.
export function OwnTemplates({ templates }: { templates: TemplateSummary[] }) {
  const { insert } = useDiagram();
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const openPanel = useTopologyStore((s) => s.openPanel);
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const add = (id: string) => {
    setError(null);
    startTransition(async () => {
      const result = await getTemplate(id).catch(() => null);
      if (!result?.ok) return setError(describeTemplateError(result?.error));
      insert(result.nodes, result.edges);
      openLibrary(null);
    });
  };
  const erase = (id: string) => {
    setError(null);
    startTransition(async () => {
      const result = await deleteTemplate(id).catch(() => null);
      setAsking(null);
      if (!result?.ok) setError(describeTemplateError(result?.error));
    });
  };

  return (
    <section aria-label="Your templates">
      <h3 className={shelf}>Yours</h3>
      <ul className={cards}>
        {templates.map(({ id, name, description, preview }) => (
          <li key={id} className="group/own relative flex">
            <TemplateCard
              name={name}
              description={description}
              preview={preview}
              disabled={pending}
              onAdd={() => add(id)}
            />
            {asking === id ? (
              <div role="group" aria-label={`Delete ${name}?`} className="absolute inset-0 flex flex-col justify-center gap-3 rounded-xl border bg-(--raised) p-3 text-center">
                <p className="line-clamp-2 font-medium">Delete “{name}”?</p>
                <div className="flex gap-2">
                  <button autoFocus type="button" onClick={() => setAsking(null)} className={`${secondary} flex-1 px-2!`}>Keep it</button>
                  <button type="button" disabled={pending} onClick={() => erase(id)} className={`${secondary} flex-1 px-2! text-(--hot)`}>Delete it</button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                aria-label={`Delete ${name}`}
                title="Delete this template"
                onClick={() => setAsking(id)}
                className="press absolute top-2 right-2 grid size-8 place-items-center rounded-lg border bg-(--raised) text-muted-foreground hover:text-(--hot) focus-visible:opacity-100 sm:opacity-0 sm:group-hover/own:opacity-100">
                <Trash2 className="size-3.5" />
              </button>
            )}
          </li>
        ))}
        <li className="flex">
          <button
            type="button"
            disabled={empty}
            onClick={() => openPanel("save-template")}
            className="press flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border border-dashed px-3 font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground disabled:opacity-40">
            <Plus className="size-4" />
            Save this design
          </button>
        </li>
      </ul>
      {error && <div className="mt-3"><Problem>{error}</Problem></div>}
    </section>
  );
}
