"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Check } from "lucide-react";
import { primary, secondary, TextField } from "@/components/controls";
import { Picture, Problem, Window } from "@/components/window";
import {
  useTopologyStore,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import { prepareSave } from "@/lib/topology/io";
import { MAX_TEMPLATE_DESCRIPTION_LENGTH, MAX_TEMPLATE_NAME_LENGTH } from "@/lib/utils";
import { saveAsTemplate, type TemplateActionError } from "../actions/template-actions";
import { useDesignPicture } from "./use-design-picture";

export function describeTemplateError(error?: TemplateActionError) {
  switch (error) {
    case undefined:
      return "Couldn't reach the server. Check your connection and try again.";
    case "unauthorized":
      return "You were signed out. Sign in again in another tab, then try again.";
    case "not_found":
      return "That template no longer exists.";
    case "limit":
      return "You have 50 templates, which is the most there can be. Delete one first.";
    case "invalid":
      return `Use a name of up to ${MAX_TEMPLATE_NAME_LENGTH} characters and a description of up to ${MAX_TEMPLATE_DESCRIPTION_LENGTH}.`;
  }
}

function SaveTemplate({ projectName, onClose }: { projectName: string; onClose: () => void }) {
  const store = useTopologyStoreApi();
  const picture = useDesignPicture();
  const [name, setName] = useState(projectName.slice(0, MAX_TEMPLATE_NAME_LENGTH));
  const [description, setDescription] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const { nodes, edges } = store.getState();
    const prepared = prepareSave(nodes, edges);
    if (!prepared.ok) return setError(prepared.message);
    startTransition(async () => {
      const result = await saveAsTemplate(name, description, prepared.topology).catch(() => null);
      if (result?.ok) return setSaved(true);
      setError(describeTemplateError(result?.error));
    });
  }

  return (
    <Window title="Save as a template" onClose={onClose}>
      <div className="min-h-0 overflow-y-auto [scrollbar-width:none]">
        <Picture preview={picture} className="h-44 border-b" />
        {saved ? (
          <div role="status" className="p-5">
            <p className="flex items-center gap-2 text-sm leading-5 font-medium">
              <Check className="size-4 text-(--ok)" />
              “{name.trim()}” is saved
            </p>
            <p className="mt-1 leading-5 text-muted-foreground">
              It is at the top of Templates, in every project of yours.
            </p>
            <div className="mt-5 flex gap-2">
              <button autoFocus type="button" onClick={onClose} className={`${primary} flex-1`}>Done</button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  store.getState().openLibrary({ tab: "templates" });
                }}
                className={`${secondary} flex-1`}>
                See it there
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4 p-5">
            <p className="leading-5 text-pretty text-muted-foreground">
              Start from this design again, or add it to another project.
            </p>
            <TextField
              label="Name"
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              onFocus={(event) => event.currentTarget.select()}
              maxLength={MAX_TEMPLATE_NAME_LENGTH}
            />
            <TextField
              label="What it is for"
              optional
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={MAX_TEMPLATE_DESCRIPTION_LENGTH}
            />
            {error && <Problem>{error}</Problem>}
            <button type="submit" disabled={pending || !name.trim()} className={`${primary} h-10! w-full disabled:opacity-60`}>
              {pending ? "Saving…" : "Save template"}
            </button>
          </form>
        )}
      </div>
    </Window>
  );
}

export function SaveTemplateDialog({ projectName }: { projectName: string }) {
  const open = useTopologyStore((s) => s.activePanel === "save-template");
  const closePanel = useTopologyStore((s) => s.closePanel);
  return open ? <SaveTemplate projectName={projectName} onClose={closePanel} /> : null;
}
