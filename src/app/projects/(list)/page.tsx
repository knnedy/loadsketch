import type { Metadata } from "next";
import { requireSession } from "@/server/session";
import { listProjects } from "@/server/projects";
import { ProjectsHeader } from "@/features/projects/components/projects-header";
import { ProjectsBrowser } from "@/features/projects/components/projects-browser";
import { NewProjectButton } from "@/features/projects/components/new-project-button";
import { DesignMoved } from "@/features/projects/components/design-moved";
import { EmptyProjects } from "@/features/projects/components/empty-projects";

export const metadata: Metadata = { title: "Projects", robots: { index: false } };

export default async function ProjectsPage() {
  const { user } = await requireSession("/projects");
  const projects = await listProjects(user.id);

  return (
    <div className="flex flex-1 flex-col">
      <ProjectsHeader user={{ name: user.name, email: user.email }}>
        {projects.length > 0 && <NewProjectButton />}
      </ProjectsHeader>
      <DesignMoved />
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
    </div>
  );
}
