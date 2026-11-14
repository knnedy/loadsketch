"use client";

import { useMemo, useState } from "react";
import { ArrowUpDown, Search } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { ProjectPreview } from "@/lib/project-preview";
import { NewProjectButton } from "./new-project-button";
import { NewProjectTile } from "./new-project-tile";
import { ProjectCard } from "./project-card";
import { TemplateSection } from "./template-section";

type SortKey = "edited" | "name" | "size";

interface ProjectItem {
  id: string;
  name: string;
  updatedAt: Date;
  preview: ProjectPreview | null;
}

const SORTS: { value: SortKey; label: string }[] = [
  { value: "edited", label: "Recently edited" },
  { value: "name", label: "Name" },
  { value: "size", label: "Size" },
];

const sizeOf = (project: ProjectItem) =>
  project.preview
    ? project.preview.componentCount + project.preview.connectionCount
    : 0;

const byName = (a: ProjectItem, b: ProjectItem) =>
  a.name.localeCompare(b.name, undefined, {
    numeric: true,
    sensitivity: "base",
  });

const COMPARATORS: Record<SortKey, (a: ProjectItem, b: ProjectItem) => number> =
  {
    edited: (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
    name: byName,
    size: (a, b) => sizeOf(b) - sizeOf(a) || byName(a, b),
  };

export function ProjectsBrowser({ projects }: { projects: ProjectItem[] }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("edited");

  const needle = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      projects
        .filter((project) => project.name.toLowerCase().includes(needle))
        .sort(COMPARATORS[sort]),
    [projects, needle, sort],
  );

  const sortLabel = SORTS.find((option) => option.value === sort)?.label ?? "";
  const noun = projects.length === 1 ? "project" : "projects";
  const countLabel = needle
    ? `${visible.length} of ${projects.length} ${noun}`
    : `${projects.length} ${noun}`;

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">
            Projects
          </h1>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            {countLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search projects"
              aria-label="Search projects"
              className="h-9 w-full pl-8 sm:w-56"
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Sort projects"
              className="flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-[13px] text-muted-foreground transition-colors outline-none hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground">
              <ArrowUpDown size={13} />
              {sortLabel}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuRadioGroup
                value={sort}
                onValueChange={(value) => setSort(value as SortKey)}>
                {SORTS.map((option) => (
                  <DropdownMenuRadioItem
                    key={option.value}
                    value={option.value}>
                    {option.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          <NewProjectButton />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="mt-8 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-6 py-16 text-center">
          <p className="text-sm text-foreground">
            No projects match &ldquo;{query.trim()}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="text-xs text-primary hover:underline">
            Clear search
          </button>
        </div>
      ) : (
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {!needle && (
            <li>
              <NewProjectTile />
            </li>
          )}
          {visible.map((project) => (
            <li key={project.id}>
              <ProjectCard
                id={project.id}
                name={project.name}
                updatedAt={project.updatedAt}
                preview={project.preview}
              />
            </li>
          ))}
        </ul>
      )}

      {!needle && (
        <div className="mt-14">
          <TemplateSection />
        </div>
      )}
    </>
  );
}
