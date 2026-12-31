import "server-only";
import { cache } from "react";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { projects, topologies } from "@/server/db/schema";
import { sanitizeRunSettings } from "@/lib/simulation/run-settings";
import { isUuid } from "@/lib/utils";
import { makeRoom } from "@/lib/topology/card-size";
import { buildProjectPreview } from "@/lib/topology/preview";

export async function listProjects(userId: string) {
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      createdAt: projects.createdAt,
      updatedAt: projects.updatedAt,
      nodes: topologies.nodes,
      edges: topologies.edges,
    })
    .from(projects)
    .leftJoin(topologies, eq(topologies.projectId, projects.id))
    .where(eq(projects.userId, userId))
    .orderBy(desc(projects.updatedAt));

  // The latest one with something on it is drawn large, with its names.
  const latest = rows.find(({ nodes }) =>
    nodes?.some((node) => node.type === "component"),
  );
  return rows.map(({ nodes, edges, ...project }) => ({
    ...project,
    preview: buildProjectPreview(makeRoom(nodes ?? []), edges ?? [], {
      named: project.id === latest?.id,
    }),
  }));
}

// Null when it isn't there or isn't theirs.
export const getProjectName = cache(async (userId: string, projectId: string) => {
  if (!isUuid(projectId)) return null;
  const [row] = await db
    .select({ name: projects.name })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1);
  return row?.name ?? null;
});

export async function getProjectWithTopology(
  userId: string,
  projectId: string,
) {
  if (!isUuid(projectId)) return null;

  const [row] = await db
    .select({
      id: projects.id,
      name: projects.name,
      nodes: topologies.nodes,
      edges: topologies.edges,
      savedAt: topologies.updatedAt,
      version: topologies.version,
      run: topologies.runSettings,
    })
    .from(projects)
    .innerJoin(topologies, eq(topologies.projectId, projects.id))
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1);

  return row
    ? { ...row, nodes: makeRoom(row.nodes), run: sanitizeRunSettings(row.run) }
    : null;
}

export async function getTopologyVersion(userId: string, projectId: string) {
  if (!isUuid(projectId)) return null;

  const [row] = await db
    .select({ version: topologies.version })
    .from(topologies)
    .innerJoin(projects, eq(projects.id, topologies.projectId))
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1);

  return row?.version ?? null;
}
