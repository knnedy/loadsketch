"use client";

import { useState, useTransition, type ReactNode } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { primary, secondary } from "@/components/buttons";
import { cn } from "@/lib/utils";
import type { SavePlace } from "../autosave/place";
import { useAutosave } from "../autosave/use-autosave";

const base = "flex shrink-0 items-center gap-1.5 px-1 text-xs";
const problem = cn(
  base,
  "rounded-md px-1.5 py-1 font-medium text-(--hot) press hover:bg-(--hot-tint)",
);

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      <span className={cn(base, "font-medium text-(--hot)")}>
        <AlertCircle size={12} />
        Not saved
      </span>
      <div
        role="alert"
        className="panel absolute top-full left-0 z-50 mt-4 w-72 p-3.5 text-[13px] leading-4.5">
        {children}
      </div>
    </div>
  );
}

function ConflictNotice({
  loadNewer,
  keepMine,
}: {
  loadNewer: () => Promise<void>;
  keepMine: () => Promise<void>;
}) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function choose(action: () => Promise<void>) {
    setFailed(false);
    startTransition(async () => {
      try {
        await action();
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <Notice>
      <p>
        This project was saved in another tab or window. Keeping yours replaces
        that version.
      </p>
      <div className="mt-2.5 flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => choose(loadNewer)}
          className={`${primary} disabled:opacity-60`}>
          Load the newer version
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => choose(keepMine)}
          className={`${secondary} disabled:opacity-60`}>
          Keep mine
        </button>
      </div>
      {failed && (
        <p className="mt-2 text-(--hot)">
          Couldn&apos;t reach the server. Try again.
        </p>
      )}
    </Notice>
  );
}

export function SaveStatus({
  place,
  initialVersion,
}: {
  place: SavePlace;
  initialVersion: number;
}) {
  const { status, message, retry, loadNewer, keepMine } = useAutosave(
    place,
    initialVersion,
  );

  if (status === "conflict") {
    return <ConflictNotice loadNewer={loadNewer} keepMine={keepMine} />;
  }

  if (status === "error") {
    return (
      <button type="button" onClick={retry} className={problem}>
        <AlertCircle size={12} />
        Not saved
        <span className="underline underline-offset-2">Retry</span>
      </button>
    );
  }

  if (status === "blocked") return <Notice>{message}</Notice>;

  if (status === "signed-out") {
    // Opens in a new tab so the unsaved edits stay on screen. Returning to
    // this tab retries the save automatically.
    return (
      <a
        href="/sign-in?redirect=%2Fprojects"
        target="_blank"
        rel="noreferrer"
        className={problem}>
        <AlertCircle size={12} />
        Signed out
        <span className="underline underline-offset-2">Sign in</span>
      </a>
    );
  }

  if (status === "saved") {
    return (
      <span role="status" className={cn(base, "text-muted-foreground")}>
        <span className="size-1.5 rounded-full bg-(--ok)" />
        <span className="truncate max-sm:sr-only">{place.saved}</span>
      </span>
    );
  }

  return (
    <span role="status" className={cn(base, "text-muted-foreground")}>
      {status === "saving" ? (
        <Loader2 size={12} className="animate-spin" />
      ) : (
        <span className="size-1.5 rounded-full bg-(--warm-fill)" />
      )}
      {status === "saving" ? "Saving" : "Unsaved"}
    </span>
  );
}
