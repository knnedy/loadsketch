import type { Metadata } from "next";
import { ResetPasswordForm } from "@/features/auth/components/password-forms";

export const metadata: Metadata = {
  title: "Choose a new password",
  robots: { index: false },
  // The address holds the key to the account.
  referrer: "no-referrer",
};

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token, error } = await searchParams;
  return <ResetPasswordForm token={typeof token === "string" && !error ? token : null} />;
}
