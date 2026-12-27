"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, inArray } from "drizzle-orm";
import { db } from "@/server/db/index";
import { projects, snapshots } from "@/server/db/schema";
import { getSession } from "@/server/session";
import { getSnapshotTopology } from "@/server/snapshots";
import { isUuid, normalizeSnapshotName } from "@/lib/utils";
import { validateTopology } from "@/lib/topology/io";
import type { AppEdge, AppNode } from "@/lib/topology/types";

const MAX_SNAPSHOTS_PER_PROJECT = 30;

export interface SnapshotSummary {
  id: string;
  name: string;
  createdAt: Date;
}

export type SnapshotActionError =
  | "unauthorized"
  | "invalid"
  | "not_found"
  | "limit";

type Failure = { ok: false; error: SnapshotActionError };

export async function createSnapshot(
  projectId: string,
  name: string,
  topology: unknown,
): Promise<{ ok: true } | Failure> {
  const session = await getSession();
  if (!session) return { ok: false, error: "unauthorized" };

  const normalizedName = normalizeSnapshotName(name);
  if (!isUuid(projectId) || normalizedName === null) {
    return { ok: false, error: "invalid" };
  }

  let validated: ReturnType<typeof validateTopology>;
  try {
    validated = validateTopology(topology);
  } catch {
    return { ok: false, error: "invalid" };
  }
  if (validated.nodes.length === 0) return { ok: false, error: "invalid" };

  const saved = await db.transaction(async (tx): Promise<{ ok: true } | Failure> => {
    // The lock makes a second request wait, so both can't take the last place.
    const [owned] = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(eq(projects.id, projectId), eq(projects.userId, session.user.id)),
      )
      .limit(1)
      .for("no key update");
    if (!owned) return { ok: false, error: "not_found" };

    const [{ total }] = await tx
      .select({ total: count() })
      .from(snapshots)
      .where(eq(snapshots.projectId, projectId));
    if (total >= MAX_SNAPSHOTS_PER_PROJECT) return { ok: false, error: "limit" };

    await tx.insert(snapshots).values({
      projectId,
      name: normalizedName,
      nodes: validated.nodes,
      edges: validated.edges,
    });
    return { ok: true };
  });

  if (saved.ok) revalidatePath("/projects/[id]", "page");
  return saved;
}

export async function restoreSnapshot(
  snapshotId: string,
): Promise<{ ok: true; nodes: AppNode[]; edges: AppEdge[] } | Failure> {
  const session = await getSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!isUuid(snapshotId)) return { ok: false, error: "invalid" };

  const row = await getSnapshotTopology(session.user.id, snapshotId);
  if (!row) return { ok: false, error: "not_found" };

  return { ok: true, nodes: row.nodes, edges: row.edges };
}

export async function deleteSnapshot(
  snapshotId: string,
): Promise<{ ok: true } | Failure> {
  const session = await getSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!isUuid(snapshotId)) return { ok: false, error: "invalid" };

  const deleted = await db
    .delete(snapshots)
    .where(
      and(
        eq(snapshots.id, snapshotId),
        inArray(
          snapshots.projectId,
          db
            .select({ id: projects.id })
            .from(projects)
            .where(eq(projects.userId, session.user.id)),
        ),
      ),
    )
    .returning({ id: snapshots.id });
  if (deleted.length === 0) return { ok: false, error: "not_found" };

  revalidatePath("/projects/[id]", "page");
  return { ok: true };
}
