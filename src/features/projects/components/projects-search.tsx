"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

interface ProjectsSearch {
  query: string;
  setQuery: (query: string) => void;
}

const ProjectsSearchContext = createContext<ProjectsSearch | null>(null);

export function ProjectsSearchProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");

  return (
    <ProjectsSearchContext.Provider value={{ query, setQuery }}>
      {children}
    </ProjectsSearchContext.Provider>
  );
}

export function useProjectsSearch(): ProjectsSearch {
  const search = useContext(ProjectsSearchContext);
  if (!search) {
    throw new Error("useProjectsSearch must be used inside its provider.");
  }
  return search;
}
