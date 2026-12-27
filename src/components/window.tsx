"use client";

import type { ReactNode, RefObject } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { CircleAlert, X } from "lucide-react";
import type { ProjectPreview } from "@/lib/topology/preview";
import { backdrop, dialog } from "./dialog";
import { dots, Drawing } from "./diagram-preview";

const sizes = {
  small: "max-w-108 top-[12dvh] max-h-[80dvh]!",
  medium: "max-w-180 top-[12dvh] max-h-[80dvh]!",
  wide: "max-w-5xl top-[8dvh] max-h-[84dvh]! md:min-h-140",
};

// Every window over a page: its title, a way out, and what it is about.
export function Window({
  title,
  size = "small",
  first,
  onClose,
  children,
}: {
  title: string;
  size?: keyof typeof sizes;
  // What has the focus when it opens. Otherwise the way out.
  first?: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdrop} />
        <Dialog.Popup initialFocus={first} className={`${dialog} flex flex-col ${sizes[size]}`}>
          <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b pr-2.5 pl-5">
            <Dialog.Title className="truncate text-[15px] font-semibold">{title}</Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              title="Close (Esc)"
              className="press grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground">
              <X className="size-4" />
            </Dialog.Close>
          </header>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// The design a window is about, on the dots of the canvas. In a small one the
// names would be too small to read, so the logos are drawn larger instead.
export function Picture({
  preview,
  named = false,
  className = "h-48",
}: {
  preview: ProjectPreview | null;
  named?: boolean;
  className?: string;
}) {
  return (
    <div aria-hidden className={`relative shrink-0 ${dots} ${className}`}>
      {preview ? (
        <Drawing
          preview={preview}
          names={named ? "under" : undefined}
          tight={!named}
          className={`absolute inset-0 size-full ${named ? "p-5" : ""}`}
        />
      ) : (
        <p className="absolute inset-0 grid place-items-center text-xs text-muted-foreground">
          <span className="bg-(--canvas) px-2 py-1">Nothing on it yet</span>
        </p>
      )}
    </div>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex gap-2 rounded-lg bg-(--hot-tint) px-3 py-2.5 leading-4.5 text-(--hot)">
      <CircleAlert className="mt-px size-4 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
