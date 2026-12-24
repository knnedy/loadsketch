"use server";

import { and, eq, sql } from "drizzle-orm";
import { db } from "@/server/db/index";
import { projects, topologies } from "@/server/db/schema";
import { getProjectWithTopology, getTopologyVersion } from "@/server/projects";
import { getSession } from "@/server/session";
import { isUuid } from "@/lib/utils";
import { validateTopology } from "@/lib/topology/io";
import type { AppEdge, AppNode } from "@/lib/topology/types";

export type SaveResult =
  | { ok: true; version: number }
  | {
      ok: false;
      error: "unauthorized" | "invalid" | "not_found" | "conflict";
    };

export interface SavedTopology {
  nodes: AppNode[];
  edges: AppEdge[];
  version: number;
}

type Failure = { ok: false; error: "unauthorized" | "not_found" };

// `baseVersion` is the version the edits started from. If another tab saved
// since, nothing is written and the user chooses which copy to keep.
export async function saveTopology(
  projectId: string,
  topology: unknown,
  baseVersion: number,
): Promise<SaveResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!isUuid(projectId) || !Number.isSafeInteger(baseVersion)) {
    return { ok: false, error: "invalid" };
  }

  let validated: ReturnType<typeof validateTopology>;
  try {
    validated = validateTopology(topology);
  } catch {
    return { ok: false, error: "invalid" };
  }

  const savedAt = new Date();

  return db.transaction(async (tx): Promise<SaveResult> => {
    const [owned] = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(eq(projects.id, projectId), eq(projects.userId, session.user.id)),
      )
      .limit(1);
    if (!owned) return { ok: false, error: "not_found" };

    const [saved] = await tx
      .update(topologies)
      .set({
        nodes: validated.nodes,
        edges: validated.edges,
        version: sql`${topologies.version} + 1`,
        updatedAt: savedAt,
      })
      .where(
        and(
          eq(topologies.projectId, projectId),
          eq(topologies.version, baseVersion),
        ),
      )
      .returning({ version: topologies.version });
    if (!saved) return { ok: false, error: "conflict" };

    // Keeps the /projects list ordered by last edit.
    await tx
      .update(projects)
      .set({ updatedAt: savedAt })
      .where(eq(projects.id, projectId));
    return { ok: true, version: saved.version };
  });
}

export async function loadTopology(
  projectId: string,
): Promise<({ ok: true } & SavedTopology) | Failure> {
  const session = await getSession();
  if (!session) return { ok: false, error: "unauthorized" };

  const project = await getProjectWithTopology(session.user.id, projectId);
  if (!project) return { ok: false, error: "not_found" };

  const { nodes, edges, version } = project;
  return { ok: true, nodes, edges, version };
}

export async function checkVersion(
  projectId: string,
): Promise<{ ok: true; version: number } | Failure> {
  const session = await getSession();
  if (!session) return { ok: false, error: "unauthorized" };

  const version = await getTopologyVersion(session.user.id, projectId);
  return version === null
    ? { ok: false, error: "not_found" }
    : { ok: true, version };
}
