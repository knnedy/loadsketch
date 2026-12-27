import { notFound } from "next/navigation";
import { requireSession } from "@/server/session";
import { getProjectWithTopology } from "@/server/projects";
import { getShareToken } from "@/server/shares";
import { listSnapshots } from "@/server/snapshots";
import { listTemplates } from "@/server/templates";
import { WorkspaceShell } from "@/features/workspace/components/workspace-shell";

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user } = await requireSession(`/projects/${id}`);

  const [project, userTemplates, snapshots, shareToken] = await Promise.all([
    getProjectWithTopology(user.id, id),
    listTemplates(user.id),
    listSnapshots(user.id, id),
    getShareToken(user.id, id),
  ]);
  if (!project) notFound();

  return (
    <WorkspaceShell
      key={project.id}
      projectId={project.id}
      projectName={project.name}
      user={{ name: user.name, email: user.email }}
      initialTopology={{ nodes: project.nodes, edges: project.edges }}
      initialRun={project.run}
      initialVersion={project.version}
      userTemplates={userTemplates}
      snapshots={snapshots}
      shareToken={shareToken}
    />
  );
}
