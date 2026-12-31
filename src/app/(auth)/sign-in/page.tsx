import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/server/session";
import { canEmail, googleState } from "@/server/services";
import { getSafeRedirect } from "@/lib/safe-redirect";
import { SignInForm } from "@/features/auth/components/sign-in-form";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Open the systems you have designed.",
  robots: { index: false },
};

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { redirect: redirectParam, error, changed } = await searchParams;
  const redirectTo = getSafeRedirect(redirectParam);

  if (await getSession()) redirect(redirectTo);

  return (
    <SignInForm
      redirectTo={redirectTo}
      google={googleState}
      canReset={canEmail}
      error={typeof error === "string" ? error : undefined}
      changed={changed === "1"}
    />
  );
}
