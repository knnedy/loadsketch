import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProjectName } from "@/server/projects";
import { getSession, requireSession } from "@/server/session";

export async function generateMetadata({ params }: LayoutProps<"/projects/[id]">): Promise<Metadata> {
  const session = await getSession();
  const name = session && (await getProjectName(session.user.id, (await params).id));
  return { title: name ?? "Project", robots: { index: false } };
}

// Checked before the loading screen is sent, because afterwards it is too late
// to answer 404. The page checks again when it reads the project.
export default async function ProjectLayout({
  children,
  params,
}: LayoutProps<"/projects/[id]">) {
  const { id } = await params;
  const { user } = await requireSession(`/projects/${id}`);
  if ((await getProjectName(user.id, id)) === null) notFound();
  return children;
}
