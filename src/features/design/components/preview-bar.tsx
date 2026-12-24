"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";

const pages = [
  ["/design", "Machines"],
  ["/design/workspace", "Workspace"],
  ["/design/landing", "Landing"],
];

// Preview chrome only. It is not part of the design.
export function PreviewBar() {
  const path = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const item =
    "press rounded-full px-2.5 py-1 text-muted-foreground hover:text-foreground aria-[current=page]:bg-[var(--hover)] aria-[current=page]:text-foreground";
  return (
    <nav
      aria-label="Design preview"
      className="floating fixed top-2 left-1/2 z-50 flex -translate-x-1/2 items-center rounded-full p-1 text-xs max-sm:static max-sm:h-11 max-sm:translate-x-0 max-sm:justify-center max-sm:rounded-none">
      {pages.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
          className={item}>
          {label}
        </Link>
      ))}
      <button
        type="button"
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        className={item}>
        Theme
      </button>
    </nav>
  );
}
