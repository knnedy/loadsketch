"use client";

import { Loader2, Plus } from "lucide-react";
import { useCreateProject } from "../_hooks/use-create-project";

export function NewProjectButton() {
  const { pending, create } = useCreateProject();

  return (
    <button
      onClick={create}
      disabled={pending}
      className="flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-[13px] font-semibold text-primary-foreground transition-transform duration-150 hover:opacity-90 active:scale-[0.97] disabled:cursor-wait disabled:opacity-70"
      style={{
        boxShadow:
          "inset 0 1px 0 0 color-mix(in oklch, var(--primary-foreground) 20%, transparent)",
      }}>
      {pending ? (
        <Loader2 size={14} className="animate-spin" />
      ) : (
        <Plus size={14} />
      )}
      New project
    </button>
  );
}
