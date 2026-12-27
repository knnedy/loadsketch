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

const MIN_PASSWORD_LENGTH = 8;

export function SignUpForm({ redirectTo }: { redirectTo: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setError(null);
    setPending(true);

    const { error: signUpError } = await authClient.signUp.email({
      name: String(formData.get("name")),
      email: String(formData.get("email")),
      password: String(formData.get("password")),
    });

    if (signUpError) {
      setError(signUpError.message ?? "Couldn't create your account.");
      setPending(false);
      return;
    }

    router.push(redirectTo);
    router.refresh();
  }

  return (
    <>
      <AuthHeading title="Create your account">
        {redirectTo.startsWith("/design")
          ? "Your design comes with you, and opens on any computer."
          : "Save your diagrams and open them anywhere."}
      </AuthHeading>
      <form onSubmit={handleSubmit} className="space-y-5">
        <AuthField
          id="name"
          label="Name"
          autoComplete="name"
          autoFocus
          required
        />
        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
        />
        <AuthField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
          required
        />
        {error && <AuthError message={error} />}
        <AuthSubmitButton pending={pending}>Create account</AuthSubmitButton>
      </form>
      <AuthSwitch
        question="Already have an account?"
        href={`/sign-in?redirect=${encodeURIComponent(redirectTo)}`}>
        Sign in
      </AuthSwitch>
    </>
  );
}
