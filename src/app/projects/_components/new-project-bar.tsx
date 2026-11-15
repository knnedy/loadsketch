"use client";

import { Loader2, Plus } from "lucide-react";
import { useCreateProject } from "../_hooks/use-create-project";

export function NewProjectBar() {
  const { pending, create } = useCreateProject();

  return (
    <button
      type="button"
      onClick={create}
      disabled={pending}
      className="flex h-13 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border text-[13px] text-muted-foreground transition-colors outline-none hover:border-primary/50 hover:bg-primary/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-wait disabled:opacity-70">
      {pending ? (
        <Loader2 size={14} className="animate-spin" />
      ) : (
        <Plus size={14} />
      )}
      New blank project
    </button>
  );
}
