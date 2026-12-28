import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { findUser } from "@/server/session";
import { getSharedProject } from "@/server/shares";
import { UserMenu } from "@/features/auth/components/user-menu";
import { importDesign } from "@/features/projects/actions/project-actions";
import { ShareViewer } from "@/features/share/components/share-viewer";

export async function generateMetadata({ params }: PageProps<"/share/[token]">): Promise<Metadata> {
  const project = await getSharedProject((await params).token);
  return {
    title: project?.name ?? "Shared design",
    description: "A system designed in Loadsketch. Look around, run traffic through it, or make a copy.",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function SharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;

  const [project, user] = await Promise.all([getSharedProject(token), findUser()]);
  if (!project) notFound();

  return (
    <ShareViewer
      key={token}
      projectName={project.name}
      initialRun={project.run}
      account={user && <UserMenu user={user} />}
      saveCopy={user ? importDesign : undefined}
      initialTopology={{ nodes: project.nodes, edges: project.edges }}
    />
  );
}
