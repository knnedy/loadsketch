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
      className={`${primary} whitespace-nowrap disabled:cursor-wait disabled:opacity-70 ${className}`}>
      {pending ? (
        <LoaderCircle className="animate-spin motion-reduce:animate-none" />
      ) : (
        <Plus />
      )}
      <span>New<span className="max-[389px]:sr-only"> project</span></span>
    </button>
  );
}
