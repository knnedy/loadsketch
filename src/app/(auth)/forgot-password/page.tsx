import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { canEmail } from "@/server/services";
import { getSafeRedirect } from "@/lib/safe-redirect";
import { ForgotPasswordForm } from "@/features/auth/components/password-forms";

export const metadata: Metadata = { title: "Forgot your password?", robots: { index: false } };

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  const redirectTo = getSafeRedirect((await searchParams).redirect);
  if (!canEmail) notFound();
  return <ForgotPasswordForm signIn={`/sign-in?redirect=${encodeURIComponent(redirectTo)}`} />;
}
