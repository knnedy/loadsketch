"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { MAX_USER_NAME_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/utils";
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
  useAuthForm,
  type GoogleState,
} from "./auth-form-parts";

// Says how long a password has to be, and when it is.
export function NewPassword({ id, label, first }: { id: string; label: string; first?: boolean }) {
  const [longEnough, setLongEnough] = useState(false);
  return (
    <AuthField
      id={id}
      label={label}
      type="password"
      autoComplete="new-password"
      minLength={MIN_PASSWORD_LENGTH}
      first={first}
      onChange={(event) => setLongEnough(event.target.value.length >= MIN_PASSWORD_LENGTH)}
      hint={
        <span className={`flex items-center gap-1 ${longEnough ? "text-foreground" : ""}`}>
          {longEnough && <Check aria-hidden className="size-3.5 text-(--ok)" />}
          At least {MIN_PASSWORD_LENGTH} characters
        </span>
      }
      required
    />
  );
}

export function SignUpForm({ redirectTo, google }: { redirectTo: string; google: GoogleState }) {
  const signIn = `/sign-in?redirect=${encodeURIComponent(redirectTo)}`;
  const { pending, problem, submit } = useAuthForm(redirectTo, (form) =>
    authClient.signUp.email({
      name: String(form.get("name")),
      email: String(form.get("email")),
      password: String(form.get("password")),
      callbackURL: "/settings",
    }),
  );

  return (
    <>
      <AuthBody>
        <AuthHeading title="Create your account">Keep your designs, open them anywhere and share them with a link.</AuthHeading>
        <AuthGoogle state={google} redirectTo={redirectTo} />
        {/* Sent before the page is ready, a password must not end up in its address. */}
        <form method="post" onSubmit={submit}>
          <AuthFields>
            <AuthField id="name" label="Name" autoComplete="name" maxLength={MAX_USER_NAME_LENGTH} first required />
            <AuthField id="email" label="Email" type="email" autoComplete="email" required />
            <NewPassword id="password" label="Password" />
          </AuthFields>
          <div className="mt-5 space-y-4">
            {problem && <AuthError problem={problem} signIn={signIn} />}
            <AuthSubmitButton pending={pending}>Create account</AuthSubmitButton>
          </div>
        </form>
        <AuthKeeps redirectTo={redirectTo} />
        <p className="mt-4 text-center text-xs text-muted-foreground">
          <Link href="/privacy" className="underline decoration-(--line) underline-offset-3 hover:text-foreground">What we keep about you</Link>
        </p>
      </AuthBody>
      <AuthOther question="Already have an account?" href={signIn} link="Sign in" />
    </>
  );
}
