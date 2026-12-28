"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Command, defaultFilter } from "cmdk";
import { Group, Search, StickyNote } from "lucide-react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { backdrop, dialog } from "@/components/dialog";
import { Scroll } from "@/components/scroll";
import { Tile } from "@/components/tile";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { isArea, isPart, lookOf, nameOf } from "@/lib/topology/kinds";

function Found({ onPick }: { onPick: () => void }) {
  const nodes = useTopologyStore((s) => s.nodes);
  const { goTo } = useDiagram();
  return nodes.map((node) => {
    const look = isPart(node) ? lookOf(node.data) : null;
    const type = look?.type ?? (isArea(node) ? "Group" : "Note");
    return (
      <Command.Item
        key={node.id}
        value={node.id}
        keywords={[nameOf(node), type]}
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

// What it is called counts for more than what it is.
const match = (_: string, search: string, [name, type]: string[] = []) =>
  Math.max(defaultFilter(name, search), defaultFilter(type, search) / 10);

const counted = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

export function Finder() {
  const open = useTopologyStore((s) => s.activePanel === "search");
  const closePanel = useTopologyStore((s) => s.closePanel);
  const parts = useTopologyStore((s) => s.nodes.filter(isPart).length);
  const links = useTopologyStore((s) => s.edges.length);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && closePanel()}>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdrop} />
        <Dialog.Popup className={`${dialog} top-[16dvh] max-w-md`}>
          <Dialog.Title className="sr-only">Find something in the diagram</Dialog.Title>
          <Command loop filter={match}>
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
              <Found onPick={closePanel} />
            </Command.List>
            </Scroll>
            <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
              {counted(parts, "component")}, {counted(links, "link")}
            </p>
          </Command>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
