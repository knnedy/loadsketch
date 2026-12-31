"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { removeDraft, type Draft } from "@/lib/draft";
import { importDesign } from "../actions/project-actions";

// Gives the new project's id, or null when it didn't work. The copy in the
// browser goes only once the account has it.
export function useMoveDesign(from: string) {
  const router = useRouter();
  return useCallback(
    async ({ id, name, nodes, edges, run }: Draft) => {
      const result = await importDesign({ id, name, nodes, edges, run }).catch(() => null);
      if (result?.ok) {
        removeDraft(id);
        return result.projectId;
      }
      if (result?.error === "unauthorized") {
        router.push(`/sign-in?redirect=${encodeURIComponent(from)}`);
      }
      return null;
    },
    [router, from],
  );
}
