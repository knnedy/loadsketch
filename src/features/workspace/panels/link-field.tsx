"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";

const COPIED_MS = 2000;

// Writes a link to the clipboard and says so for a moment.
export function useCopyLink() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  const write = async (link: string) => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
  };
  return { copied, write };
}

export const NOT_COPIED = "The browser didn't allow copying. Select the link and copy it.";

export function LinkField({ link }: { link: string }) {
  return (
    <div className="mt-4 flex items-center rounded-lg border border-(--field) bg-(--well)">
      <input
        readOnly
        value={link}
        aria-label="Share link"
        onFocus={(event) => event.currentTarget.select()}
        className="h-10 min-w-0 flex-1 truncate rounded-lg bg-transparent px-3"
      />
      <a
        href={link}
        target="_blank"
        rel="noreferrer"
        className="press mr-1 flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground">
        Open
        <ExternalLink className="size-3.5" />
      </a>
    </div>
  );
}
