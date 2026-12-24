"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import {
  deleteTemplate,
  getTemplate,
  type TemplateSummary,
} from "../actions/template-actions";
import { describeTemplateError } from "../panels/save-template-dialog";

const ERASE =
  "press shrink-0 rounded-md text-xs font-medium text-(--hot) hover:bg-(--hot-tint)";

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
      const result = await getTemplate(id);
      if (!result.ok) return setError(describeTemplateError(result.error));
      insert(result.nodes, result.edges);
      openLibrary(null);
    });
  };
  const erase = (id: string) => {
    setError(null);
    startTransition(async () => {
      const result = await deleteTemplate(id);
      setAsking(null);
      if (!result.ok) setError(describeTemplateError(result.error));
    });
  };

  return (
    <section aria-label="Your templates" className="space-y-1 pb-1.5">
      {templates.map(({ id, name, description }) => (
        <div key={id} className="group/own flex items-center gap-1 rounded-lg pr-1 hover:bg-(--hover)">
          <button
            type="button"
            disabled={pending}
            onClick={() => add(id)}
            className="min-w-0 flex-1 px-2 py-2 text-left disabled:opacity-60">
            <span className="block truncate font-medium">{name}</span>
            {description && (
              <span className="block truncate text-xs text-muted-foreground">{description}</span>
            )}
          </button>
          {asking === id ? (
            <button type="button" disabled={pending} onClick={() => erase(id)} className={`${ERASE} h-7 px-2`}>
              Delete?
            </button>
          ) : (
            <button
              type="button"
              aria-label={`Delete ${name}`}
              onClick={() => setAsking(id)}
              className={`${ERASE} grid size-7 place-items-center focus-visible:opacity-100 sm:opacity-0 sm:group-hover/own:opacity-100`}>
              <Trash2 className="size-3.5" />
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        disabled={empty}
        onClick={() => openPanel("save-template")}
        className="press flex h-9 w-full items-center gap-2 rounded-lg border border-dashed px-2.5 font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground disabled:opacity-40">
        <Plus className="size-4" />
        Save this diagram as a template
      </button>
      {error && (
        <p role="alert" className="px-1 pt-1 text-xs text-(--hot)">
          {error}
        </p>
      )}
    </section>
  );
}
