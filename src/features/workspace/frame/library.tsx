"use client";

import { useEffect, useRef, useState } from "react";
import { Command } from "cmdk";
import { ChevronDown, Search, X } from "lucide-react";
import { Scroll } from "@/components/scroll";
import { Logo } from "@/components/logo";
import { Tile } from "@/components/tile";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useRun } from "@/features/run/run-provider";
import {
  categories,
  componentCatalog,
  type ComponentDef,
} from "@/lib/catalog/components";
import { ownKinds, searchCatalog } from "@/lib/catalog/search";
import { templates, type Template } from "@/lib/catalog/templates";
import { DRAG_TYPE } from "@/lib/topology/connection";
import { isPart, kindOf } from "@/lib/topology/kinds";
import { MAX_LABEL_LENGTH } from "@/lib/topology/limits";
import type { TemplateSummary } from "../actions/template-actions";
import { useRecentComponentIds } from "../hooks/use-recent-components";
import { OwnTemplates } from "./own-templates";

const byId = new Map(componentCatalog.map((item) => [item.id, item]));

// Shown of each category until someone asks for the rest.
const FEW = 5;

const row =
  "flex h-10 cursor-default items-center gap-2.5 rounded-lg px-2 font-medium data-selected:bg-(--hover)";

function Row({
  item,
  list,
  typed = false,
  onPick,
  onDrop,
}: {
  item: ComponentDef;
  list: string;
  typed?: boolean;
  onPick: (item: ComponentDef) => void;
  onDrop: () => void;
}) {
  return (
    <Command.Item
      value={`${list} ${item.id}`}
      draggable
      onDragEnd={onDrop}
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, item.id);
        event.dataTransfer.effectAllowed = "copy";
      }}
      onSelect={() => onPick(item)}
      className={row}>
      <Tile icon={item.icon} kind={kindOf(item.category)} size={28} />
      <span className="truncate">{item.label}</span>
      {typed && item.type !== item.label && (
        <span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">
          {item.type}
        </span>
      )}
    </Command.Item>
  );
}

function Components() {
  const { at, after } = useTopologyStore((s) => s.library)!;
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const names = useRun((s) => s.names);
  const { addComponent } = useDiagram();
  const recent = useRecentComponentIds();
  const [search, setSearch] = useState("");
  const chosen = useTopologyStore((s) => {
    const parts = s.nodes.filter((node) => node.selected && isPart(node));
    return parts.length === 1 ? parts[0].id : undefined;
  });
  const before = after ?? (at ? undefined : chosen);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [value, setValue] = useState("");
  const query = search.trim().slice(0, MAX_LABEL_LENGTH);
  const found = searchCatalog(query);
  const close = () => openLibrary(null);
  const pick = (item: ComponentDef) => {
    addComponent(item, { at, after });
    recent.record(item.id);
    close();
  };
  return (
    <Command loop shouldFilter={false} value={value} onValueChange={setValue} className="flex min-h-0 flex-1 flex-col">
      <label className="mx-3 flex h-9 shrink-0 items-center gap-2 rounded-lg border bg-(--well) px-2.5 has-focus-visible:border-primary">
        <Search aria-hidden className="size-4 text-muted-foreground" />
        <Command.Input
          autoFocus
          value={search}
          onValueChange={setSearch}
          placeholder="Search components"
          className="w-full bg-transparent text-[13px] outline-none!"
        />
      </label>
      <p className="px-4 pt-2 pb-1 text-xs text-muted-foreground">
        {before
          ? `Goes after ${names.get(before)}, already connected`
          : "Choose one to add"}
        {!before && (
          <span className="max-sm:hidden">, or drag it onto the canvas</span>
        )}
      </p>
      <Scroll className="flex-1">
      <Command.List className="library-list px-2 pb-3">
        {query ? (
          <>
            {found.length > 0 && (
              <Command.Group>
                {found.map((item) => (
                  <Row key={item.id} item={item} list="found" typed onPick={pick} onDrop={close} />
                ))}
              </Command.Group>
            )}
            <Command.Group
              heading={found.length ? `Or add “${query}” as your own` : `Nothing by that name. Add “${query}” as`}>
              {ownKinds.map(({ kind, item }) => (
                <Command.Item
                  key={item.id}
                  value={`own ${item.id}`}
                  onSelect={() => pick({ ...item, label: query })}
                  className={row}>
                  <Tile icon={item.icon} kind={kindOf(item.category)} size={28} />
                  {kind}
                </Command.Item>
              ))}
            </Command.Group>
          </>
        ) : (
          <>
            {recent.ids.length > 0 && (
              <Command.Group heading="Recent">
                {recent.ids.map((id) => {
                  const item = byId.get(id);
                  return item && <Row key={id} item={item} list="recent" onPick={pick} onDrop={close} />;
                })}
              </Command.Group>
            )}
            {categories.map(({ category, label }) => {
              const items = componentCatalog.filter((item) => item.category === category);
              // One more row is no longer than the row that offers it.
              const few = !open.has(category) && items.length > FEW + 1;
              return (
                <Command.Group key={category} heading={label}>
                  {(few ? items.slice(0, FEW) : items).map((item) => (
                    <Row key={item.id} item={item} list="all" onPick={pick} onDrop={close} />
                  ))}
                  {few && (
                    <Command.Item
                      value={`more ${category}`}
                      onSelect={() => {
                        setOpen(new Set([...open, category]));
                        setValue(`all ${items[FEW].id}`);
                      }}
                      className={`${row} text-muted-foreground`}>
                      <span className="grid w-7 place-items-center">
                        <ChevronDown aria-hidden className="size-4" />
                      </span>
                      {items.length - FEW} more
                    </Command.Item>
                  )}
                </Command.Group>
              );
            })}
          </>
        )}
      </Command.List>
      </Scroll>
    </Command>
  );
}

function TemplateCard({ template }: { template: Template }) {
  const { addTemplate } = useDiagram();
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const icons = [...new Set(template.components.map((c) => byId.get(c.componentId)?.icon))];
  return (
    <button
      type="button"
      onClick={() => {
        addTemplate(template);
        openLibrary(null);
      }}
      className="press flex w-full flex-col rounded-[12px] border bg-(--raised) p-3.5 text-left hover:border-(--line)">
      <span className="flex gap-2">
        {icons.slice(0, 6).map((icon) => icon && <Logo key={icon} icon={icon} size={18} />)}
      </span>
      <span className="mt-3 block font-semibold">{template.name}</span>
      <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
        {template.description}
      </span>
    </button>
  );
}

export function Library({ userTemplates }: { userTemplates?: TemplateSummary[] }) {
  const library = useTopologyStore((s) => s.library);
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const box = useRef<HTMLElement>(null);
  const [dragging, setDragging] = useState(false);
  const open = library !== null;
  useEffect(() => {
    if (!open) return;
    const press = ({ target }: PointerEvent) => {
      const inside = (target as Element).closest("[data-dock]");
      if (!inside && !box.current?.contains(target as Node)) openLibrary(null);
    };
    addEventListener("pointerdown", press, true);
    return () => removeEventListener("pointerdown", press, true);
  }, [open, openLibrary]);
  if (!library) return null;
  const { tab } = library;
  return (
    <aside
      ref={box}
      // Out of the way while dragging. Removing it would end the drag.
      onDragStart={() => setTimeout(() => setDragging(true))}
      onDragEnd={() => setDragging(false)}
      aria-label={tab === "components" ? "Add a component" : "Templates"}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") openLibrary(null);
      }}
      className={`panel absolute bottom-20 left-1/2 z-30 flex h-[min(480px,calc(100%-6rem))] ${tab === "templates" ? "w-160" : "w-80"} max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-col overflow-hidden text-[13px] ${dragging ? "invisible" : ""}`}>
      <div className="flex h-12 shrink-0 items-center justify-between pr-2 pl-4 text-sm font-semibold">
        {tab === "components" ? "Add a component" : "Templates"}
        <button
          type="button"
          aria-label="Close"
          onClick={() => openLibrary(null)}
          className="press grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
      {tab === "components" ? (
        <Components key={`${library.after}${library.at?.x}`} />
      ) : (
        <Scroll className="flex-1"><div className="space-y-2.5 px-3 pb-3">
          <p className="px-1 text-xs text-muted-foreground">
            A template goes beside what is already there.
          </p>
          {userTemplates && <OwnTemplates templates={userTemplates} />}
          <div className="grid gap-2.5 sm:grid-cols-2">
            {templates.map((template) => (
              <TemplateCard key={template.id} template={template} />
            ))}
          </div>
        </div></Scroll>
      )}
    </aside>
  );
}
