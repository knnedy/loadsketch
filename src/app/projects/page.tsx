import type { Metadata } from "next";
import { requireSession } from "@/server/session";
import { listProjects } from "@/server/projects";
import { ProjectsHeader } from "@/features/projects/components/projects-header";
import { ProjectsBrowser } from "@/features/projects/components/projects-browser";
import { ProjectsSearchProvider } from "@/features/projects/components/projects-search";
import { EmptyProjects } from "@/features/projects/components/empty-projects";

export const metadata: Metadata = { title: "Projects | Faultscape" };

export default async function ProjectsPage() {
  const { user } = await requireSession();
  const projects = await listProjects(user.id);

  return (
    <ProjectsSearchProvider>
      <div className="flex flex-1 flex-col">
        <ProjectsHeader user={{ name: user.name, email: user.email }} />

        <main className="mx-auto w-full max-w-300 flex-1 px-8 py-10">
          {projects.length === 0 ? (
            <EmptyProjects />
          ) : (
            <ProjectsBrowser
              projects={projects.map(({ id, name, updatedAt, preview }) => ({
                id,
                name,
                updatedAt,
                preview,
              }))}
            />
          )}
        </main>
      </div>
    </ProjectsSearchProvider>
  );
}
