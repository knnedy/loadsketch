"use client";

import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Heading1,
  Heading2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  type LucideIcon,
} from "lucide-react";
import type { SlashItem, SlashItemId, SlashState } from "./note-slash";
import { cn } from "@/lib/utils";

const ICONS: Record<SlashItemId, LucideIcon> = {
  title: Heading1,
  heading: Heading2,
  bullet: List,
  ordered: ListOrdered,
  checklist: ListChecks,
  divider: Minus,
};

const GAP = 6;
const MARGIN = 8;

// Sits under the typed "/" and flips above it near the bottom of the window.
// It is attached to the page, not the canvas, so it stays the same size
// however far the diagram is zoomed.
export function SlashMenu({
  state,
  index,
  host,
  onHover,
}: {
  state: SlashState;
  index: number;
  host?: HTMLElement | null;
  onHover: (index: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    const { rect } = state;
    if (!element || !rect) return;
    const { width, height } = element.getBoundingClientRect();
    const fitsBelow = rect.bottom + GAP + height <= window.innerHeight - MARGIN;
    const left = Math.min(rect.left, window.innerWidth - width - MARGIN);
    element.style.left = `${Math.max(MARGIN, left)}px`;
    element.style.top = `${
      fitsBelow ? rect.bottom + GAP : Math.max(MARGIN, rect.top - GAP - height)
    }px`;
  }, [state]);

  return createPortal(
    <div
      ref={ref}
      role="listbox"
      aria-label="Blocks"
      // Keeps the caret in the note: pressing an item must not move focus.
      onMouseDown={(event) => event.preventDefault()}
      className="fixed z-50 w-64 rounded-xl border border-border bg-popover p-1.5 shadow-xl">
      {state.items.map((item: SlashItem, position) => {
        const Icon = ICONS[item.id];
        return (
          <div
            key={item.id}
            role="option"
            aria-selected={position === index}
            onMouseEnter={() => onHover(position)}
            onClick={() => state.command(item)}
            className={cn(
              "flex h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-[13px] text-foreground",
              position === index && "bg-accent",
            )}>
            <span className="flex size-6 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <Icon size={14} />
            </span>
            {item.label}
            <span className="ml-auto font-mono text-[11px] text-muted-foreground">
              {item.hint}
            </span>
          </div>
        );
      })}
    </div>,
    host ?? document.body,
  );
}
