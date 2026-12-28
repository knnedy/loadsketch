"use client";

import { authClient } from "@/lib/auth-client";
import {
  AuthError,
  AuthField,
  AuthHeading,
  AuthKeeps,
  AuthSubmitButton,
  useAuthForm,
} from "./auth-form-parts";

export function SignInForm({ redirectTo }: { redirectTo: string }) {
  const { pending, problem, submit } = useAuthForm(redirectTo, (form) =>
    authClient.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    }),
  );

  return (
    <>
      <AuthHeading
        title="Sign in to Loadsketch"
        question="New here?"
        href={`/sign-up?redirect=${encodeURIComponent(redirectTo)}`}
        link="Create an account"
      />
      {/* Sent before the page is ready, a password must not end up in its address. */}
      <form method="post" onSubmit={submit} className="space-y-5">
        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          first
          required
        />
        <AuthField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
        />
        {problem && <AuthError problem={problem} signIn="/sign-in" />}
        <AuthSubmitButton pending={pending}>Sign in</AuthSubmitButton>
      </form>
      <AuthKeeps redirectTo={redirectTo} />
    </>
  );
}
