"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import {
  AuthError,
  AuthField,
  AuthHeading,
  AuthKeeps,
  AuthSubmitButton,
  useAuthForm,
} from "./auth-form-parts";

const MIN_PASSWORD_LENGTH = 8;

export function SignUpForm({ redirectTo }: { redirectTo: string }) {
  const [longEnough, setLongEnough] = useState(false);
  const signIn = `/sign-in?redirect=${encodeURIComponent(redirectTo)}`;
  const { pending, problem, submit } = useAuthForm(redirectTo, (form) =>
    authClient.signUp.email({
      name: String(form.get("name")),
      email: String(form.get("email")),
      password: String(form.get("password")),
    }),
  );

  return (
    <>
      <AuthHeading
        title="Create your account"
        question="Already have one?"
        href={signIn}
        link="Sign in"
      />
      {/* Sent before the page is ready, a password must not end up in its address. */}
      <form method="post" onSubmit={submit} className="space-y-5">
        <AuthField
          id="name"
          label="Name"
          autoComplete="name"
          first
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
          onChange={(event) => setLongEnough(event.target.value.length >= MIN_PASSWORD_LENGTH)}
          hint={
            <span className={`flex items-center gap-1 ${longEnough ? "text-foreground" : ""}`}>
              {longEnough && <Check aria-hidden className="size-3.5 text-(--ok)" />}
              At least {MIN_PASSWORD_LENGTH} characters
            </span>
          }
          required
        />
        {problem && <AuthError problem={problem} signIn={signIn} />}
        <AuthSubmitButton pending={pending}>Create account</AuthSubmitButton>
      </form>
      <AuthKeeps redirectTo={redirectTo} />
    </>
  );
}
