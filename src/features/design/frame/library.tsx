"use client";

import { Icon } from "@iconify/react";
import { Command } from "cmdk";
import { Search, X } from "lucide-react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { categories, componentCatalog } from "@/lib/catalog/components";
import { templates, type Template } from "@/lib/catalog/templates";
import { DRAG_TYPE } from "../canvas/canvas";
import { Tile } from "../canvas/part-node";
import { isPart, lookOf } from "../kinds";
import { Scroll } from "../scroll";
import { useWorkspace } from "../use-workspace";

const byId = new Map(componentCatalog.map((item) => [item.id, item]));

function Components() {
  const { library, openLibrary, addComponent, names } = useWorkspace();
  const { at, after, once } = library!;
  const chosen = useTopologyStore((s) => {
    const parts = s.nodes.filter((node) => node.selected && isPart(node));
    return parts.length === 1 ? parts[0].id : undefined;
  });
  const before = after ?? (at ? undefined : chosen);
  return (
    <Command loop className="flex min-h-0 flex-1 flex-col">
      <label className="mx-3 flex h-9 shrink-0 items-center gap-2 rounded-lg border bg-(--well) px-2.5 has-focus-visible:border-primary">
        <Search aria-hidden className="size-4 text-muted-foreground" />
        <Command.Input
          autoFocus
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
        {categories.map(({ category, label }) => (
          <Command.Group key={category} heading={label}>
            {componentCatalog
              .filter((item) => item.category === category)
              .map((item) => {
                const { icon, kind, type } = lookOf({ componentId: item.id, category });
                return (
                  <Command.Item
                    key={item.id}
                    value={`${item.label} ${label}`}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData(DRAG_TYPE, item.id);
                      event.dataTransfer.effectAllowed = "copy";
                    }}
                    onSelect={() => {
                      addComponent(item, { at, after });
                      if (once) openLibrary(null);
                    }}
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
              })}
          </Command.Group>
        ))}
      </Command.List>
      </Scroll>
    </Command>
  );
}

function TemplateCard({ template }: { template: Template }) {
  const { addTemplate, openLibrary } = useWorkspace();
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

export function Library() {
  const { library, openLibrary } = useWorkspace();
  if (!library) return null;
  const { tab } = library;
  return (
    <aside
      aria-label={tab === "components" ? "Add a component" : "Templates"}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") openLibrary(null);
      }}
      className="panel absolute top-3 bottom-3 left-24 z-30 max-sm:left-3 flex w-72 max-w-[calc(100%-1.5rem)] flex-col overflow-hidden text-[13px]">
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
          {templates.map((template) => (
            <TemplateCard key={template.id} template={template} />
          ))}
        </div></Scroll>
      )}
    </aside>
  );
}
