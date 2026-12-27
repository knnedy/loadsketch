"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { hasWork, readDraft } from "@/lib/draft";
import { useMoveDesign } from "../hooks/use-move-design";

// Brings in a design made before signing in, and says so: on a shared computer
// it may be someone else's.
export function DesignMoved() {
  const router = useRouter();
  const move = useMoveDesign("/projects");
  const [state, setState] = useState<{ name: string; ok: boolean } | null>(null);

  const start = useCallback(async () => {
    const found = readDraft();
    if (found?.kind !== "draft" || !hasWork(found.draft)) return null;
    const { name } = found.draft;
    const ok = (await move(found.draft)) !== null;
    if (ok) router.refresh();
    return { name, ok };
  }, [router, move]);

  useEffect(() => {
    void start().then(setState);
  }, [start]);

  if (!state) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-3 border-b bg-(--raised) px-5 py-2 text-[13px]">
      <p className="min-w-0">
        {state.ok
          ? `“${state.name}” was made in this browser before you signed in. It is in your projects now.`
          : `“${state.name}” couldn’t be moved to your account. It is still in this browser.`}
      </p>
      {state.ok ? (
        <button type="button" aria-label="Close" onClick={() => setState(null)} className="press grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          <X className="size-4" />
        </button>
      ) : (
        <button type="button" onClick={() => void start().then(setState)} className="press shrink-0 font-medium text-primary">
          Try again
        </button>
      )}
    </div>
  );
}
