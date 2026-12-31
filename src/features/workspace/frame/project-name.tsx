"use client";

import { useState } from "react";
import { MAX_PROJECT_NAME_LENGTH, normalizeProjectName } from "@/lib/utils";
import type { SavePlace } from "../autosave/place";

export function ProjectName({
  place,
  initialName,
  onRename,
}: {
  place: SavePlace;
  initialName: string;
  onRename: (name: string) => void;
}) {
  const [name, setName] = useState(initialName);
  const [draft, setDraft] = useState(initialName);
  const [failed, setFailed] = useState(false);

  async function commit() {
    const next = normalizeProjectName(draft);
    setDraft(next || name);
    if (!next || next === name) return;
    setFailed(false);
    setName(next);
    const result = await place.rename(next).catch(() => null);
    if (result?.ok) return onRename(next);
    setName(name);
    setDraft(name);
    setFailed(true);
  }

  return (
    <>
      <input
        aria-label="Project name"
        value={draft}
        maxLength={MAX_PROJECT_NAME_LENGTH}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (event.key === "Escape") setDraft(name);
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className="field-sizing-content h-6 max-w-72 min-w-12 lg:max-w-md truncate rounded-md bg-transparent px-1.5 text-sm font-semibold hover:bg-(--hover)"
      />
      {failed && (
        <span role="alert" className="text-xs whitespace-nowrap text-(--hot)">
          Not renamed. Try again.
        </span>
      )}
    </>
  );
}
