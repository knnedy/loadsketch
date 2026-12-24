"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { designIds, designs } from "../designs";

// Preview chrome only. It is not part of any design.
export function PreviewBar() {
  const path = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const item =
    "shrink-0 rounded-md px-2.5 py-1 text-neutral-400 hover:text-white aria-[current=page]:bg-white/15 aria-[current=page]:text-white focus-visible:outline-2 focus-visible:outline-white";
  const links = [
    ["/design", "Clean plus"],
    ["/design/all", "First five"],
    ...designIds.map((id) => [`/design/${id}`, designs[id].name]),
  ];
  return (
    <nav
      aria-label="Design preview"
      className="flex h-11 items-center gap-1 overflow-x-auto bg-neutral-900 px-3 font-sans text-xs">
      {links.map(([href, label]) => (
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
        className={`${item} ml-auto`}>
        Light / dark
      </button>
    </nav>
  );
}
