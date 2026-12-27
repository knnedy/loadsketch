"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@iconify/react";
import { Command } from "cmdk";
import { Search, X } from "lucide-react";
import { Scroll } from "@/components/scroll";
import { Tile } from "@/components/tile";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useRun } from "@/features/run/run-provider";
import {
  categories,
  componentCatalog,
  type ComponentDef,
} from "@/lib/catalog/components";
import { templates, type Template } from "@/lib/catalog/templates";
import { DRAG_TYPE } from "@/lib/topology/connection";
import { isPart, lookOf } from "@/lib/topology/kinds";
import type { TemplateSummary } from "../actions/template-actions";
import { useRecentComponentIds } from "../hooks/use-recent-components";
import { OwnTemplates } from "./own-templates";

const byId = new Map(componentCatalog.map((item) => [item.id, item]));

function Row({
  item,
  group,
  onPick,
  onDrop,
}: {
  item: ComponentDef;
  group: string;
  onPick: (item: ComponentDef) => void;
  onDrop: () => void;
}) {
  const { icon, kind, type } = lookOf({ componentId: item.id, category: item.category });
  return (
    <Command.Item
      value={`${item.label} ${group}`}
      draggable
      onDragEnd={onDrop}
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, item.id);
        event.dataTransfer.effectAllowed = "copy";
      }}
      onSelect={() => onPick(item)}
      className="flex h-10 cursor-default items-center gap-2.5 rounded-lg px-2 font-medium data-selected:bg-(--hover)">
      <Tile icon={icon} kind={kind} size={28} />
      <span className="truncate">{item.label}</span>
      {item.label.startsWith("Generic") && (
        <span className="ml-auto text-xs font-normal text-muted-foreground">
          {type}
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
  const pick = (item: ComponentDef) => {
    addComponent(item, { at, after });
    recent.record(item.id);
    openLibrary(null);
  };
  return (
    <Command loop className="flex min-h-0 flex-1 flex-col">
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
        <Command.Empty className="px-2 py-6 text-center text-muted-foreground">
          No component with that name.
        </Command.Empty>
        {!search && recent.ids.length > 0 && (
          <Command.Group heading="Recent">
            {recent.ids.map((id) => {
              const item = byId.get(id);
              return item && <Row key={id} item={item} group="Recent" onPick={pick} onDrop={() => openLibrary(null)} />;
            })}
          </Command.Group>
        )}
        {categories.map(({ category, label }) => (
          <Command.Group key={category} heading={label}>
            {componentCatalog
              .filter((item) => item.category === category)
              .map((item) => (
                <Row key={item.id} item={item} group={label} onPick={pick} onDrop={() => openLibrary(null)} />
              ))}
          </Command.Group>
        ))}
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
      className="press block w-full rounded-[12px] border bg-(--raised) p-3.5 text-left hover:border-(--line)">
      <span className="flex gap-2">
        {icons.slice(0, 6).map((icon) => icon && <Icon key={icon} icon={icon} width={18} height={18} />)}
      </span>
      <span className="mt-3 block font-semibold">{template.name}</span>
      <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
        {template.description}
      </span>
    </button>
  );
}

export function Library({ userTemplates }: { userTemplates: TemplateSummary[] }) {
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
      className={`panel absolute bottom-20 left-1/2 z-30 flex h-[min(480px,calc(100%-6rem))] w-80 max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-col overflow-hidden text-[13px] ${dragging ? "invisible" : ""}`}>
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
          <OwnTemplates templates={userTemplates} />
          {templates.map((template) => (
            <TemplateCard key={template.id} template={template} />
          ))}
        </div></Scroll>
      )}
    </aside>
  );
}
