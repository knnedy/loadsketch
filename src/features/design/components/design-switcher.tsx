"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Contrast } from "lucide-react";

const pages = [
  ["/design", "Foundations"],
  ["/design/workspace", "Workspace"],
  ["/design/landing", "Landing"],
  ["/design/projects", "Projects"],
];

// Preview chrome only. It is not part of the design.
export function DesignSwitcher() {
  const path = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <nav
      aria-label="Design preview"
      className="flex h-9 shrink-0 items-center gap-1 bg-primary px-3 text-xs text-primary-foreground">
      <span className="mr-2 hidden opacity-70 sm:inline">Design preview</span>
      {pages.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
          className="press rounded px-2 py-1 opacity-75 hover:opacity-100 aria-[current=page]:bg-primary-foreground/15 aria-[current=page]:font-semibold aria-[current=page]:opacity-100">
          {label}
        </Link>
      ))}
      <button
        type="button"
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        className="press ml-auto flex items-center gap-1.5 rounded px-2 py-1 hover:bg-primary-foreground/15">
        <Contrast className="size-3.5" /> Theme
      </button>
    </nav>
  );
}
