"use client";

import { useEffect, useRef, useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { ArrowUpDown, Search } from "lucide-react";
import { secondary } from "@/components/controls";
import { Choices, Divider, popup } from "@/components/menu";
import { useViewMode, type ViewMode } from "../hooks/use-view-mode";
import { Examples } from "./examples";
import { LastProject } from "./last-project";
import { ProjectCard, ProjectRow, type ProjectItem } from "./project-card";

type Order = "edited" | "name" | "size";

const ORDERS: { value: Order; label: string }[] = [
  { value: "edited", label: "Last edited" },
  { value: "name", label: "Name" },
  { value: "size", label: "Size" },
];
const VIEWS: { value: ViewMode; label: string }[] = [
  { value: "grid", label: "Pictures" },
  { value: "list", label: "List" },
];

// Up to this many can be seen at once, so there is nothing to search.
const FEW = 5;

const sizeOf = ({ preview }: ProjectItem) => preview?.componentCount ?? 0;
const byName = (a: ProjectItem, b: ProjectItem) =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });

const compare: Record<Order, (a: ProjectItem, b: ProjectItem) => number> = {
  edited: (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
  name: byName,
  size: (a, b) => sizeOf(b) - sizeOf(a) || byName(a, b),
};

function SearchBox({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const typing = (event.target as Element).closest?.("input, textarea");
      const command = (event.metaKey || event.ctrlKey) && event.key === "k";
      if (!command && (typing || event.key !== "/")) return;
      event.preventDefault();
      input.current?.select();
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);
  return (
    <label className="relative flex-1 basis-40 sm:flex-none sm:basis-56">
      <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
      <input
        ref={input}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && onChange("")}
        placeholder="Search projects"
        aria-label="Search projects"
        className="h-9 w-full rounded-lg border border-(--field) bg-(--well) pr-3 pl-9 text-sm placeholder:text-muted-foreground max-sm:text-base [&::-webkit-search-cancel-button]:hidden"
      />
    </label>
  );
}

export function ProjectsBrowser({ projects }: { projects: ProjectItem[] }) {
  const { view, setView } = useViewMode();
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<Order>("edited");
  const needle = query.trim().toLowerCase();
  // They arrive with the last edited first.
  const last = projects.find(({ preview }) => preview?.componentCount);
  const others = projects.filter((project) => project !== last);
  const shown = (needle ? projects : others)
    .filter(({ name }) => name.toLowerCase().includes(needle))
    .sort(compare[order]);

  return (
    <>
      {last && <LastProject {...last} />}
      <main className="mx-auto w-full max-w-440 flex-1 px-5 pt-10 pb-20 sm:px-8">
        {others.length > 0 && (
          <section aria-labelledby="projects" className="mb-20">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="projects" className="mr-auto text-title font-semibold tracking-tight max-sm:w-full">
                {needle ? "Found" : last ? "Other projects" : "Projects"}
              </h2>
              {projects.length > FEW && <SearchBox value={query} onChange={setQuery} />}
              {others.length > 1 && <Menu.Root>
                <Menu.Trigger className={secondary}>
                  <ArrowUpDown className="text-muted-foreground" />
                  {ORDERS.find((item) => item.value === order)!.label}
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner align="end" sideOffset={6} className="z-50 outline-none">
                    <Menu.Popup className={popup}>
                      <Choices label="Order by" value={order} options={ORDERS} onChange={setOrder} />
                      <Divider />
                      <Choices label="Show as" value={view} options={VIEWS} onChange={setView} />
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>}
            </div>
            {shown.length > 0 ? (
              <ul
                className={
                  view === "grid"
                    ? "mt-5 grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-5"
                    : "mt-5 divide-y overflow-hidden rounded-2xl border bg-card"
                }>
                {shown.map((project) => (
                  <li key={project.id}>
                    {view === "grid" ? <ProjectCard {...project} /> : <ProjectRow {...project} />}
                  </li>
                ))}
              </ul>
            ) : (
              <p role="status" className="py-16 text-center text-sm text-muted-foreground">
                No project is called “{query.trim()}”.{" "}
                <button type="button" onClick={() => setQuery("")} className="font-medium text-primary hover:underline">
                  Clear the search
                </button>
              </p>
            )}
          </section>
        )}
        <Examples />
      </main>
    </>
  );
}
