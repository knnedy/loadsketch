import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/server/session";
import { googleState } from "@/server/services";
import { getSafeRedirect } from "@/lib/safe-redirect";
import { SignUpForm } from "@/features/auth/components/sign-up-form";

export const metadata: Metadata = {
  title: "Create an account",
  description: "Keep your designs, open them anywhere and share them with a link.",
  robots: { index: false },
};

export default async function SignUpPage({ searchParams }: PageProps<"/sign-up">) {
  const { redirect: redirectParam } = await searchParams;
  const redirectTo = getSafeRedirect(redirectParam);

  if (await getSession()) redirect(redirectTo);

  return <SignUpForm redirectTo={redirectTo} google={googleState} />;
}
