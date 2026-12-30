"use client";

import type { Way } from "../use-break";

// Each way with what it means, because the names alone don't say how bad it gets.
export function BreakList({ ways, onDone, className = "" }: { ways: Way[]; onDone?: () => void; className?: string }) {
  return (
    <div className={className}>
      {ways.map(({ label, says, icon, run }) => (
        <button
          key={label}
          type="button"
          onClick={() => {
            run();
            onDone?.();
          }}
          className="press flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left outline-none hover:bg-(--hover) focus-visible:bg-(--hover) [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
          {icon}
          <span className="min-w-0">
            <span className="block text-sm leading-5 font-medium">{label}</span>
            <span className="block text-xs leading-4 text-muted-foreground">{says}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
