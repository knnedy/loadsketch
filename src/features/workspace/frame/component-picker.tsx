"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Command } from "cmdk";
import { Blocks, Search, X } from "lucide-react";
import { Logo } from "@/components/logo";
import { Scroll } from "@/components/scroll";
import { Tile } from "@/components/tile";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useRun } from "@/features/run/run-provider";
import { categories, componentCatalog, type ComponentDef } from "@/lib/catalog/components";
import { ownKinds, searchCatalog } from "@/lib/catalog/search";
import { componentById, startGroups } from "@/lib/catalog/start";
import { DRAG_TYPE } from "@/lib/topology/connection";
import { isPart, kindOf } from "@/lib/topology/kinds";
import { MAX_LABEL_LENGTH } from "@/lib/topology/limits";
import type { NodeCategory } from "@/lib/topology/types";
import { useRecentComponentIds } from "../hooks/use-recent-components";

type Shelf = "start" | NodeCategory;

const shelves = categories.map(({ category, label }) => {
  const items = componentCatalog.filter((item) => item.category === category);
  return { category, label, items, icon: items[0].icon };
});

// The nearest item in that direction, by where things are on screen.
function nextTo(list: HTMLElement, key: string) {
  const items = [...list.querySelectorAll<HTMLElement>("[data-pick]")];
  const at = items.findIndex((item) => item.dataset.selected === "true");
  if (at < 0) return items[0];
  if (key === "ArrowLeft") return items[at - 1];
  if (key === "ArrowRight") return items[at + 1];
  const from = items[at].getBoundingClientRect();
  const down = key === "ArrowDown";
  const rows = items
    .map((item) => ({ item, box: item.getBoundingClientRect() }))
    .filter(({ box }) => (down ? box.top >= from.bottom - 1 : box.bottom <= from.top + 1))
    .sort((a, b) =>
      a.box.top === b.box.top
        ? Math.abs(a.box.left - from.left) - Math.abs(b.box.left - from.left)
        : down
          ? a.box.top - b.box.top
          : b.box.top - a.box.top,
    );
  return rows[0]?.item;
}

function Cell({
  item,
  value,
  label = item.label,
  onPick,
  onDrop,
}: {
  item: ComponentDef;
  value: string;
  label?: string;
  onPick: () => void;
  // Left out for what can't be dragged, because it still needs its name.
  onDrop?: () => void;
}) {
  return (
    <Command.Item
      value={value}
      data-pick={value}
      draggable={!!onDrop}
      onDragEnd={onDrop}
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, item.id);
        event.dataTransfer.effectAllowed = "copy";
      }}
      onSelect={onPick}
      className="flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-[10px] px-1.5 pt-3 pb-2.5 text-center data-selected:bg-(--hover)">
      <Tile icon={item.icon} kind={kindOf(item.category)} size={42} />
      <span className="line-clamp-2 w-full text-xs leading-4 font-medium text-balance wrap-break-word">
        {label}
      </span>
    </Command.Item>
  );
}

const Grid = ({ heading, children }: { heading?: string; children: ReactNode }) => (
  <Command.Group heading={heading} className="picker-group">
    {children}
  </Command.Group>
);

function ShelfButton({
  icon,
  label,
  on,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      // Typing and the arrow keys go on working after a click here.
      onPointerDown={(event) => event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className="flex h-8 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left font-medium whitespace-nowrap text-muted-foreground hover:bg-(--hover) hover:text-foreground focus-visible:-outline-offset-2! aria-pressed:bg-primary/10 aria-pressed:text-primary [&_svg]:size-4 [&_svg]:shrink-0">
      {icon}
      {label}
    </button>
  );
}

export function ComponentPicker({ onClose }: { onClose: () => void }) {
  const { at, after } = useTopologyStore((s) => s.library)!;
  const names = useRun((s) => s.names);
  const { addComponent } = useDiagram();
  const recent = useRecentComponentIds();
  const list = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState("");
  const [shelf, setShelf] = useState<Shelf>("start");
  const [value, setValue] = useState("");
  const chosen = useTopologyStore((s) => {
    const parts = s.nodes.filter((node) => node.selected && isPart(node));
    return parts.length === 1 ? parts[0].id : undefined;
  });
  const before = after ?? (at ? undefined : chosen);
  const query = search.trim().slice(0, MAX_LABEL_LENGTH);
  const found = searchCatalog(query);
  const open = shelves.find(({ category }) => category === shelf);
  const recents = recent.ids
    .map(componentById)
    .filter((item): item is ComponentDef => !!item);

  const pick = (item: ComponentDef) => {
    addComponent(item, { at, after });
    recent.record(item.id);
    onClose();
  };
  const show = (next: Shelf) => {
    setSearch("");
    setShelf(next);
    const first = shelves.find(({ category }) => category === next)?.items[0];
    setValue(first ? `all ${first.id}` : "");
  };
  const move = (event: KeyboardEvent) => {
    if (!event.key.startsWith("Arrow") || event.nativeEvent.isComposing) return;
    if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    // In the list of shelves the arrows have nothing to move.
    if (!(event.target instanceof HTMLInputElement) || !list.current) return;
    event.preventDefault();
    const next = nextTo(list.current, event.key);
    if (next) setValue(next.dataset.pick!);
  };

  const cells = (items: ComponentDef[], name: string) =>
    items.map((item) => (
      <Cell
        key={item.id}
        item={item}
        value={`${name} ${item.id}`}
        onPick={() => pick(item)}
        onDrop={onClose}
      />
    ));
  const [name, id = ""] = value.split(" ");
  const over = name === "own" ? undefined : componentById(id);

  return (
    <Command
      shouldFilter={false}
      value={value}
      onValueChange={setValue}
      onKeyDown={move}
      className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b pr-2.5 pl-4.5">
        <Search aria-hidden className="size-4.5 shrink-0 text-muted-foreground" />
        <Command.Input
          autoFocus
          value={search}
          onValueChange={setSearch}
          aria-label="Search components"
          placeholder={`Search ${componentCatalog.length} components`}
          className="h-full w-full min-w-0 bg-transparent text-[15px] outline-none! placeholder:text-muted-foreground"
        />
        <button
          type="button"
          aria-label="Close"
          title="Close (Esc)"
          onClick={onClose}
          className="press grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 max-sm:flex-col">
        <nav
          aria-label="Kinds of component"
          className="picker-shelves flex shrink-0 gap-0.5 p-2 max-sm:border-b sm:w-46 sm:flex-col sm:border-r">
          <ShelfButton
            icon={<Blocks />}
            label="Start here"
            on={!query && shelf === "start"}
            onClick={() => show("start")}
          />
          {shelves.map(({ category, label, icon }) => (
            <ShelfButton
              key={category}
              icon={<Logo icon={icon} size={16} />}
              label={label}
              on={!query && shelf === category}
              onClick={() => show(category)}
            />
          ))}
        </nav>
        <Scroll key={query ? "found" : shelf} className="flex-1">
          <Command.List ref={list} className="px-3 pt-1 pb-3">
            {query ? (
              <>
                {found.length > 0 && <Grid heading="Found">{cells(found, "found")}</Grid>}
                <Grid heading={found.length ? `Or add “${query}” as your own` : `Nothing by that name. Add “${query}” as your own`}>
                  {ownKinds.map(({ kind, item }) => (
                    <Cell
                      key={item.id}
                      item={item}
                      value={`own ${item.id}`}
                      label={kind}
                      onPick={() => pick({ ...item, label: query })}
                    />
                  ))}
                </Grid>
              </>
            ) : open ? (
              <Grid heading={open.label}>{cells(open.items, "all")}</Grid>
            ) : (
              <>
                {recents.length > 0 && <Grid heading="Used recently">{cells(recents, "recent")}</Grid>}
                {startGroups.map(({ label, items }, i) => (
                  <Grid key={label} heading={label}>
                    {cells(items, `start${i}`)}
                  </Grid>
                ))}
              </>
            )}
          </Command.List>
        </Scroll>
      </div>
      <p className="flex h-10 shrink-0 items-center justify-between gap-4 border-t px-4.5 text-xs whitespace-nowrap text-muted-foreground">
        <span className="truncate max-sm:hidden">
          {over && (
            <>
              <span className="font-medium text-foreground">{over.label}</span>
              {over.type !== over.label && <span className="ml-2">{over.type}</span>}
            </>
          )}
        </span>
        <span className="truncate">
          {before ? (
            <>
              Goes after <span className="font-medium text-foreground">{names.get(before)}</span>, already connected
            </>
          ) : (
            <>
              <span className="sm:hidden">Tap to add</span>
              <span className="max-sm:hidden">Click to add, or drag it onto the canvas</span>
            </>
          )}
        </span>
      </p>
    </Command>
  );
}
