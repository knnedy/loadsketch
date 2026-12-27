"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import {
  AuthError,
  AuthField,
  AuthHeading,
  AuthSubmitButton,
  AuthSwitch,
} from "./auth-form-parts";

export function SignInForm({ redirectTo }: { redirectTo: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setError(null);
    setPending(true);

    const { error: signInError } = await authClient.signIn.email({
      email: String(formData.get("email")),
      password: String(formData.get("password")),
    });

    if (signInError) {
      setError(signInError.message ?? "Couldn't sign in. Please try again.");
      setPending(false);
      return;
    }

    router.push(redirectTo);
    router.refresh();
  }

  return (
    <>
      <AuthHeading title="Sign in to Faultscape">
        Your diagrams are where you left them.
      </AuthHeading>
      <form onSubmit={handleSubmit} className="space-y-5">
        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus
          required
        />
        <AuthField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
        />
        {error && <AuthError message={error} />}
        <AuthSubmitButton pending={pending}>Sign in</AuthSubmitButton>
      </form>
      <AuthSwitch
        question="New here?"
        href={`/sign-up?redirect=${encodeURIComponent(redirectTo)}`}>
        Create an account
      </AuthSwitch>
    </>
  );
}
