"use client";

import type { ReactNode } from "react";
import { ScrollArea } from "@base-ui/react/scroll-area";

// Scrolls without the browser's bar: a thin one floats over the content while
// it is in use, and the edges fade where there is more to see.
export function Scroll({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <ScrollArea.Root className={`relative flex min-h-0 flex-col ${className}`}>
      <ScrollArea.Viewport className="scroll-view min-h-0 flex-1 overscroll-contain">
        <ScrollArea.Content style={{ minWidth: 0 }}>{children}</ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar className="scroll-bar">
        <ScrollArea.Thumb className="scroll-thumb" />
      </ScrollArea.Scrollbar>
    </ScrollArea.Root>
  );
}
