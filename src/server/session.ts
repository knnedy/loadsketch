import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionCookie } from "better-auth/cookies";
import { auth, type Session } from "@/server/auth";

export const getSession = cache(
  async (): Promise<Session | null> =>
    auth.api.getSession({ headers: await headers() }),
);

// For pages that anyone can see. They still open when accounts can't be
// reached, as if nobody were signed in. Better Auth logs the reason.
export async function findUser(): Promise<{ name: string; email: string } | null> {
  if (!getSessionCookie(await headers())) return null;
  const session = await getSession().catch(() => null);
  return session && { name: session.user.name, email: session.user.email };
}

// `from` is where signing in leads back to.
export async function requireSession(from: string): Promise<Session> {
  const session = await getSession();
  if (!session) redirect(`/sign-in?redirect=${encodeURIComponent(from)}`);
  return session;
}
