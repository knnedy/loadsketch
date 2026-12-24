"use client";

import { useMemo, useState } from "react";
import { ArrowUpDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ProjectPreview } from "@/lib/topology/preview";
import { useViewMode } from "../_hooks/use-view-mode";
import { ContinueCard } from "./continue-card";
import { NewProjectBar } from "./new-project-bar";
import { NewProjectButton } from "./new-project-button";
import { ProjectCard } from "./project-card";
import { ProjectRow, ProjectRowHeader } from "./project-row";
import { useProjectsSearch } from "./projects-search";
import { RelativeTime } from "@/components/relative-time";
import { TemplateSection } from "./template-section";
import { ViewToggle } from "./view-toggle";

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
  const { query, setQuery } = useProjectsSearch();
  const { view, setView } = useViewMode();
  const [sort, setSort] = useState<SortKey>("edited");

  const needle = query.trim().toLowerCase();

  const latest = useMemo(
    () =>
      projects.reduce<ProjectItem | null>(
        (best, project) =>
          !best || project.updatedAt.getTime() > best.updatedAt.getTime()
            ? project
            : best,
        null,
      ),
    [projects],
  );
  const featured = needle ? null : latest;

  const visible = useMemo(
    () =>
      projects
        .filter(
          (project) =>
            project.id !== featured?.id &&
            project.name.toLowerCase().includes(needle),
        )
        .sort(COMPARATORS[sort]),
    [projects, featured, needle, sort],
  );

  const sortLabel = SORTS.find((option) => option.value === sort)?.label ?? "";
  const noun = projects.length === 1 ? "project" : "projects";

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">
            Projects
          </h1>
          <p className="mt-1.5 font-mono text-sm text-muted-foreground">
            {needle
              ? `${visible.length} of ${projects.length} ${noun}`
              : `${projects.length} ${noun}`}
            {latest && (
              <>
                {" · "}Last edited <RelativeTime date={latest.updatedAt} />
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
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

          <ViewToggle value={view} onChange={setView} />
          <NewProjectButton />
        </div>
      </div>

      {featured && (
        <section aria-label="Continue where you left off" className="mt-8">
          <h2 className="mb-3 font-mono text-[11px] tracking-widest text-muted-foreground uppercase">
            Continue where you left off
          </h2>
          <ContinueCard
            id={featured.id}
            name={featured.name}
            updatedAt={featured.updatedAt}
            preview={featured.preview}
          />
        </section>
      )}

      {needle && visible.length === 0 && (
        <p className="mt-8 text-sm text-muted-foreground">
          No projects match &ldquo;{query.trim()}&rdquo;.{" "}
          <button
            type="button"
            onClick={() => setQuery("")}
            className="text-primary hover:underline">
            Clear search
          </button>
        </p>
      )}

      {visible.length > 0 && (
        <section aria-labelledby="all-projects" className="mt-14">
          <h2
            id="all-projects"
            className="text-lg font-semibold tracking-tight text-foreground">
            {needle ? "Results" : "All projects"}
          </h2>

          {view === "grid" ? (
            <ul className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
          ) : (
            <div className="mt-4">
              <ProjectRowHeader />
              <ul className="flex flex-col gap-2">
                {visible.map((project) => (
                  <li key={project.id}>
                    <ProjectRow
                      id={project.id}
                      name={project.name}
                      updatedAt={project.updatedAt}
                      preview={project.preview}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!needle && (
            <div className="mt-5">
              <NewProjectBar />
            </div>
          )}
        </section>
      )}

      <div className="mt-14">
        <TemplateSection />
      </div>
    </>
  );
}
