import { notFound } from "next/navigation";
import { ownsProject } from "@/server/projects";
import { requireSession } from "@/server/session";

// Checked before the loading screen is sent, because afterwards it is too late
// to answer 404. The page checks again when it reads the project.
export default async function ProjectLayout({
  children,
  params,
}: LayoutProps<"/projects/[id]">) {
  const { id } = await params;
  const { user } = await requireSession(`/projects/${id}`);
  if (!(await ownsProject(user.id, id))) notFound();
  return children;
}
