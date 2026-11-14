"use client";

import { Loader2, Plus } from "lucide-react";
import { useCreateProject } from "../_hooks/use-create-project";

export function NewProjectTile() {
  const { pending, create } = useCreateProject();

  return (
    <button
      type="button"
      onClick={create}
      disabled={pending}
      className="group flex h-full min-h-60 w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border text-muted-foreground transition-[transform,border-color,background-color,color] duration-200 ease-out outline-none hover:-translate-y-0.5 hover:border-primary/50 hover:bg-primary/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/50 active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 motion-reduce:hover:translate-y-0">
      <span className="flex size-10 items-center justify-center rounded-full bg-muted transition-colors group-hover:bg-primary/12 group-hover:text-primary">
        {pending ? (
          <Loader2 size={18} className="animate-spin" />
        ) : (
          <Plus size={18} />
        )}
      </span>
      <span className="flex flex-col items-center gap-0.5">
        <span className="text-sm font-semibold text-foreground">
          New project
        </span>
        <span className="text-xs">Start from a blank canvas</span>
      </span>
    </button>
  );
}
