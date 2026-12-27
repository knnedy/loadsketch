"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { primary } from "@/components/controls";
import { useCreateProject } from "../hooks/use-create-project";

export function NewProjectButton({ className = "" }: { className?: string }) {
  const { pending, create } = useCreateProject();
  return (
    <button
      type="button"
      onClick={create}
      disabled={pending}
      className={`${primary} disabled:cursor-wait disabled:opacity-70 ${className}`}>
      {pending ? (
        <LoaderCircle className="animate-spin motion-reduce:animate-none" />
      ) : (
        <Plus />
      )}
      New project
    </button>
  );
}
