"use client";

import { useTheme } from "next-themes";

// Preview chrome only. It is not part of the design.
export function PreviewBar() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <div className="flex h-8 items-center justify-between bg-neutral-900 px-3 font-sans text-xs text-neutral-400">
      Design preview. Nothing here is saved.
      <button
        type="button"
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        className="rounded px-2 py-0.5 hover:text-white focus-visible:outline-2 focus-visible:outline-white">
        Light / dark
      </button>
    </div>
  );
}
