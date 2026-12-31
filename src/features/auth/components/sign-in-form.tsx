"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import {
  AuthBody,
  AuthError,
  AuthField,
  AuthFields,
  AuthGoogle,
  AuthHeading,
  AuthKeeps,
  AuthOther,
  AuthSubmitButton,
  problemFrom,
  useAuthForm,
  type GoogleState,
} from "./auth-form-parts";

export function SignInForm({
  redirectTo,
  google,
  canReset,
  error,
  changed,
}: {
  redirectTo: string;
  google: GoogleState;
  canReset: boolean;
  // What Google sent back, when it didn't work.
  error?: string;
  // They come from choosing a new password.
  changed: boolean;
}) {
  const { pending, problem, submit } = useAuthForm(redirectTo, (form) =>
    authClient.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    }),
  );
  const back = problemFrom(error);
  const shown = problem ?? (back && !pending ? { text: back } : null);
  const query = `?redirect=${encodeURIComponent(redirectTo)}`;

  return (
    <>
      <AuthBody>
        <AuthHeading title="Sign in">Your designs are where you left them.</AuthHeading>
        {changed && (
          <p role="status" className="mb-5 flex items-center gap-2 rounded-lg bg-(--ok-tint) px-3 py-2.5 text-sm">
            <Check aria-hidden className="size-4 shrink-0" />
            Your password is changed. Sign in with the new one.
          </p>
        )}
        <AuthGoogle state={google} redirectTo={redirectTo} />
        {/* Sent before the page is ready, a password must not end up in its address. */}
        <form method="post" onSubmit={submit}>
          <AuthFields>
            <AuthField id="email" label="Email" type="email" autoComplete="email" first required />
            <AuthField id="password" label="Password" type="password" autoComplete="current-password" required />
          </AuthFields>
          {canReset && (
            <Link href={`/forgot-password${query}`} className="mt-3 block w-fit text-sm font-medium text-muted-foreground hover:text-foreground hover:underline">
              Forgot your password?
            </Link>
          )}
          <div className="mt-5 space-y-4">
            {shown && <AuthError problem={shown} />}
            <AuthSubmitButton pending={pending}>Sign in</AuthSubmitButton>
          </div>
        </form>
        <AuthKeeps redirectTo={redirectTo} />
      </AuthBody>
      <AuthOther question="New to Surgescape?" href={`/sign-up${query}`} link="Create an account" />
    </>
  );
}
