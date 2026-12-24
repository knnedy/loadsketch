"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Command } from "cmdk";
import { Group, Search, StickyNote } from "lucide-react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { Tile } from "../canvas/part-node";
import { isArea, isPart, lookOf, nameOf } from "@/lib/topology/kinds";
import { Scroll } from "../scroll";
import { useWorkspace } from "../use-workspace";
import { Keys } from "./menu";

const backdrop = "fixed inset-0 z-40 bg-black/25 dark:bg-black/50";
const sheet =
  "panel fixed left-1/2 z-50 max-h-[80dvh] w-[calc(100%-2rem)] -translate-x-1/2 overflow-hidden text-[13px] outline-none";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function Found({ onPick }: { onPick: () => void }) {
  const nodes = useTopologyStore((s) => s.nodes);
  const { goTo } = useWorkspace();
  return nodes.map((node) => {
    const look = isPart(node) ? lookOf(node.data) : null;
    const type = look?.type ?? (isArea(node) ? "Group" : "Note");
    return (
      <Command.Item
        key={node.id}
        value={`${nameOf(node)} ${type} ${node.id}`}
        onSelect={() => {
          goTo({ kind: "node", id: node.id });
          onPick();
        }}
        className="flex h-10 items-center gap-2.5 rounded-lg px-2 data-selected:bg-(--hover)">
        {look ? (
          <Tile icon={look.icon} kind={look.kind} size={28} />
        ) : (
          <span className="grid size-7 place-items-center text-muted-foreground [&_svg]:size-4">
            {isArea(node) ? <Group /> : <StickyNote />}
          </span>
        )}
        <span className="truncate font-medium">{nameOf(node)}</span>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">{type}</span>
      </Command.Item>
    );
  });
}

export function Finder({ open, onOpenChange }: Props) {
  const { host } = useWorkspace();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal container={host}>
        <Dialog.Backdrop className={backdrop} />
        <Dialog.Popup className={`${sheet} top-[16dvh] max-w-md`}>
          <Dialog.Title className="sr-only">Find something in the diagram</Dialog.Title>
          <Command loop>
            <label className="flex h-12 items-center gap-2.5 border-b px-4">
              <Search aria-hidden className="size-4 text-muted-foreground" />
              <Command.Input
                autoFocus
                placeholder="Find in this diagram"
                className="w-full bg-transparent text-sm outline-none!"
              />
            </label>
            <Scroll className="max-h-80">
            <Command.List className="p-2">
              <Command.Empty className="py-6 text-center text-muted-foreground">
                Nothing with that name.
              </Command.Empty>
              <Found onPick={() => onOpenChange(false)} />
            </Command.List>
            </Scroll>
          </Command>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const shortcuts: [string, [string, string[]][]][] = [
  ["Build", [
    ["Add a component", ["mod", "K"]],
    ["Group what is selected", ["mod", "G"]],
    ["Duplicate", ["mod", "D"]],
    ["Remove", ["Delete"]],
    ["Undo", ["mod", "Z"]],
    ["Redo", ["mod", "Shift", "Z"]],
  ]],
  ["Run", [
    ["Play or pause", ["Space"]],
    ["Back or forward a second", ["←", "→"]],
  ]],
  ["Look around", [
    ["Find in the diagram", ["/"]],
    ["Show everything", ["mod", "0"]],
    ["Only the canvas", ["mod", "\\"]],
    ["Select everything", ["mod", "A"]],
    ["Select with a box", ["Shift", "Drag"]],
    ["Clear the selection", ["Esc"]],
  ]],
];

export function Shortcuts({ open, onOpenChange }: Props) {
  const { host } = useWorkspace();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal container={host}>
        <Dialog.Backdrop className={backdrop} />
        <Dialog.Popup className={`${sheet} top-[14dvh] flex max-w-sm flex-col`}>
          <Scroll className="flex-1"><div className="p-5">
          <Dialog.Title className="text-base font-semibold">Keyboard shortcuts</Dialog.Title>
          {shortcuts.map(([title, items]) => (
            <section key={title} className="mt-4">
              <h3 className="text-xs text-muted-foreground">{title}</h3>
              <dl className="mt-1.5 space-y-1.5">
                {items.map(([label, keys]) => (
                  <div key={label} className="flex justify-between">
                    <dt>{label}</dt>
                    <dd><Keys keys={keys} /></dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          </div></Scroll>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
