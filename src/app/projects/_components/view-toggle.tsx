"use client";

import { LayoutGrid, List } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ViewMode } from "../_hooks/use-view-mode";

const OPTIONS = [
  { value: "grid", label: "Grid view", icon: LayoutGrid },
  { value: "list", label: "List view", icon: List },
] as const;

export function ViewToggle({
  value,
  onChange,
}: {
  value: ViewMode;
  onChange: (value: ViewMode) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Project layout"
      className="flex h-9 overflow-hidden rounded-lg border border-border bg-card">
      {OPTIONS.map(({ value: option, label, icon: Icon }) => (
        <button
          key={option}
          type="button"
          aria-label={label}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            "flex h-full w-9 items-center justify-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-inset",
            value === option
              ? "bg-accent text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}>
          <Icon size={14} />
        </button>
      ))}
    </div>
  );
}
