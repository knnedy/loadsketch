"use client";

import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Icon } from "@iconify/react";
import { useReactFlow, useViewport } from "@xyflow/react";
import { Minus, Plus as PlusIcon, Redo2, Undo2 } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { categories, componentCatalog } from "@/lib/catalog/components";
import { usePlusContext } from "./use-plus";

const button =
  "press grid h-9 min-w-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground disabled:pointer-events-none disabled:opacity-35";

const Divider = () => <span aria-hidden className="mx-1 h-5 w-px bg-border" />;

export function Toolbar({
  adding,
  setAdding,
}: {
  adding: boolean;
  setAdding: (open: boolean) => void;
}) {
  const { add, selected, undo, redo, canUndo, canRedo, tall } = usePlusContext();
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();
  const [host, setHost] = useState<HTMLElement | null>(null);
  return (
    <div className="panel flex h-12 items-center p-1.5">
      <Popover.Root open={adding} onOpenChange={setAdding}>
        <Popover.Trigger className="press flex h-9 items-center gap-1.5 rounded-lg bg-primary pr-3 pl-2.5 text-[13px] font-semibold text-primary-foreground hover:opacity-90">
          <PlusIcon className="size-4" />
          Add
          <kbd className="ml-1 font-sans text-xs font-medium opacity-75 max-sm:hidden">
            ⌘K
          </kbd>
        </Popover.Trigger>
        <span ref={setHost} className="contents" />
        <Popover.Portal container={host}>
          <Popover.Positioner align="center" sideOffset={12} className="z-50">
            <Popover.Popup className="panel w-80 max-w-[92vw] overflow-hidden outline-none">
              <Command className="bg-transparent">
                <CommandInput placeholder="Search components" />
                {selected && (
                  <p className="px-3 pt-2 text-xs text-muted-foreground">
                    Connects after {selected.data.label}
                  </p>
                )}
                <CommandList className="max-h-96">
                  <CommandEmpty>No component with that name.</CommandEmpty>
                  {categories.map(({ category, label }) => (
                    <CommandGroup key={category} heading={label}>
                      {componentCatalog
                        .filter((item) => item.category === category)
                        .map((item) => (
                          <CommandItem
                            key={item.id}
                            value={`${item.label} ${label}`}
                            onSelect={() => {
                              add(item);
                              setAdding(false);
                            }}
                            className="h-9 gap-2.5 rounded-lg px-2">
                            <Icon icon={item.icon} width={18} height={18} />
                            {item.label}
                          </CommandItem>
                        ))}
                    </CommandGroup>
                  ))}
                </CommandList>
              </Command>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <Divider />
      <button type="button" aria-label="Undo" title="Undo (⌘Z)" disabled={!canUndo} onClick={undo} className={button}>
        <Undo2 className="size-4" />
      </button>
      <button type="button" aria-label="Redo" title="Redo (⇧⌘Z)" disabled={!canRedo} onClick={redo} className={button}>
        <Redo2 className="size-4" />
      </button>
      {!tall && (
        <>
          <Divider />
          <button type="button" aria-label="Zoom out" onClick={() => zoomOut()} className={button}>
            <Minus className="size-4" />
          </button>
          <button
            type="button"
            title="Fit the diagram on screen"
            aria-label={`Zoom ${Math.round(zoom * 100)}%. Fit the diagram on screen`}
            onClick={() => fitView({ maxZoom: 1.25, padding: "16%", duration: 250 })}
            className={`${button} w-12 text-[13px]`}>
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" aria-label="Zoom in" onClick={() => zoomIn()} className={button}>
            <PlusIcon className="size-4" />
          </button>
        </>
      )}
    </div>
  );
}
