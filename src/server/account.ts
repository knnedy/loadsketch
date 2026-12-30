import "server-only";
import { count, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { accounts, projects, templates } from "@/server/db/schema";

// What goes with an account when it is deleted.
export async function countKept(userId: string) {
  const [[designs], [own]] = await Promise.all([
    db.select({ count: count() }).from(projects).where(eq(projects.userId, userId)),
    db.select({ count: count() }).from(templates).where(eq(templates.userId, userId)),
  ]);
  return { projects: designs.count, templates: own.count };
}

// How someone can sign in.
export async function findWaysIn(userId: string) {
  const rows = await db
    .select({ id: accounts.id, provider: accounts.providerId })
    .from(accounts)
    .where(eq(accounts.userId, userId));
  const of = (provider: string) => rows.find((row) => row.provider === provider)?.id ?? null;
  return { password: of("credential") !== null, google: of("google") };
}
