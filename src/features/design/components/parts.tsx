"use client";

import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Icon } from "@iconify/react";
import { Check, Minus, Plus, TriangleAlert } from "lucide-react";
import { useReactFlow, useViewport } from "@xyflow/react";
import { cn } from "@/lib/utils";
import { palette } from "../scene";
import { useEditorContext } from "../use-editor";

export function ProjectName() {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-sm">
      <span className="text-muted-foreground max-sm:hidden">Projects /</span>
      <span className="truncate font-semibold">Online shop</span>
    </span>
  );
}

// The answer, in one line. Click it to go to the moment things broke.
export function Verdict({
  className = "",
  detail = true,
  sign = true,
}: {
  className?: string;
  detail?: boolean;
  sign?: boolean;
}) {
  const { verdict, seek, select } = useEditorContext();
  const { at, tone } = verdict;
  const Sign = tone === "good" ? Check : TriangleAlert;
  const body = (
    <>
      {sign && tone !== "none" && (
        <Sign
          aria-hidden
          className={cn("size-4 shrink-0", detail && "mt-0.5")}
          style={{ color: tone === "bad" ? "var(--hot)" : "var(--ok)" }}
        />
      )}
      <span className="min-w-0">
        <span className="font-semibold">{verdict.text}</span>
        {detail && verdict.detail && (
          <span className="block text-[13px] font-normal text-muted-foreground">
            {verdict.detail}
          </span>
        )}
      </span>
    </>
  );
  const look = cn("flex items-start gap-2 text-left text-sm", className);
  return (
    <div aria-live="polite">
      {at ? (
        <button
          type="button"
          onClick={() => {
            seek(at.second);
            select(at.id);
          }}
          className={cn("press hover:bg-(--hover)", look)}>
          {body}
        </button>
      ) : (
        <p className={look}>{body}</p>
      )}
    </div>
  );
}

export function AddMenu({
  side = "bottom",
  className = "",
}: {
  side?: "top" | "bottom";
  className?: string;
}) {
  const { add } = useEditorContext();
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        className={`press flex h-9 shrink-0 items-center gap-1.5 rounded-lg pr-3 pl-2.5 text-[13px] font-medium hover:bg-(--hover) ${className}`}>
        <Plus className="size-4" />
        Add
      </Popover.Trigger>
      <span ref={setHost} className="contents" />
      <Popover.Portal container={host}>
        <Popover.Positioner side={side} align="start" sideOffset={12} className="z-50">
          <Popover.Popup className="panel enter w-52 p-1.5 outline-none">
            {palette.map((part) => (
              <button
                key={part.label}
                type="button"
                onClick={() => {
                  add(part);
                  setOpen(false);
                }}
                className="press flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium hover:bg-(--hover)">
                <Icon icon={part.icon} width={18} height={18} />
                {part.label}
              </button>
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function Zoom({ className = "" }: { className?: string }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();
  const button =
    "press grid h-8 min-w-8 place-items-center rounded-md text-muted-foreground hover:bg-(--hover) hover:text-foreground";
  return (
    <div className={`flex items-center text-xs max-sm:hidden ${className}`}>
      <button type="button" aria-label="Zoom out" onClick={() => zoomOut()} className={button}>
        <Minus className="size-3.5" />
      </button>
      <button
        type="button"
        aria-label="Fit the diagram on screen"
        onClick={() => fitView({ maxZoom: 1.15, padding: "18%", duration: 250 })}
        className={`${button} w-11`}>
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" aria-label="Zoom in" onClick={() => zoomIn()} className={button}>
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}
