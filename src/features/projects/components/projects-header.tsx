"use client";

import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Moon, Search, Sun, Waypoints } from "lucide-react";
import { useProjectsSearch } from "./projects-search";
import { UserMenu, type AppUser } from "@/features/auth/components/user-menu";

const subscribe = () => () => {};
const detectMac = () => /Mac|iPhone|iPad/.test(navigator.userAgent);

export function ProjectsHeader({ user }: { user: AppUser }) {
  const { resolvedTheme, setTheme } = useTheme();
  const { query, setQuery } = useProjectsSearch();
  const inputRef = useRef<HTMLInputElement>(null);
  const isMac = useSyncExternalStore(subscribe, detectMac, () => false);
  const isDark = resolvedTheme === "dark";

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-30 grid h-14 shrink-0 grid-cols-[1fr_minmax(0,28rem)_1fr] items-center gap-4 border-b border-border bg-background/80 px-4 backdrop-blur-md">
      <div className="flex items-center gap-2">
        <Link
          href="/projects"
          aria-label="Projects"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/12 text-primary transition-colors hover:bg-primary/20">
          <Waypoints size={16} />
        </Link>
        <span className="hidden text-sm text-muted-foreground sm:inline">
          /
        </span>
        <span className="hidden px-1.5 text-[15px] font-semibold text-foreground sm:inline">
          Projects
        </span>
      </div>

      <label className="flex h-9 items-center gap-2.5 rounded-[10px] border border-border bg-card px-3 text-muted-foreground transition-colors focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20">
        <Search size={14} className="shrink-0" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setQuery("");
              e.currentTarget.blur();
            }
          }}
          placeholder="Search projects and templates"
          aria-label="Search projects and templates"
          className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
        />
        <kbd className="hidden shrink-0 rounded-md border border-border px-1.5 py-px font-mono text-[11px] sm:block">
          {isMac ? "⌘K" : "Ctrl K"}
        </kbd>
      </label>

      <div className="flex items-center justify-end gap-3">
        <button
          onClick={() => setTheme(isDark ? "light" : "dark")}
          aria-label="Toggle theme"
          title="Toggle theme"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
          <Sun size={15} className="hidden dark:block" />
          <Moon size={15} className="block dark:hidden" />
        </button>

        <div className="h-5 w-px bg-border" />
        <UserMenu user={user} />
      </div>
    </header>
  );
}
