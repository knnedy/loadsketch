"use client";

import { useState } from "react";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { primary } from "@/components/buttons";
import { authClient } from "@/lib/auth-client";
import { AuthBack, AuthBody, AuthError, AuthField, AuthHeading, AuthSubmitButton, useAuthForm } from "./auth-form-parts";
import { NewPassword } from "./sign-up-form";

export function ForgotPasswordForm({ signIn }: { signIn: string }) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { pending, problem, submit } = useAuthForm(null, async (form) => {
    const email = String(form.get("email"));
    const answer = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    if (!answer.error) setSentTo(email);
    return answer;
  });

  return (
    <>
      <AuthBody>
        {sentTo ? (
          <div role="status">
            <span className="mb-5 grid size-12 place-items-center rounded-xl bg-(--ok-tint)">
              <MailCheck aria-hidden className="size-6" />
            </span>
            <AuthHeading title="Look in your email">
              If <span className="font-medium break-words text-foreground">{sentTo}</span> has an account, a link to choose a new
              password is on its way. It works for one hour.
            </AuthHeading>
            <button type="button" onClick={() => setSentTo(null)} className="text-sm font-medium underline decoration-(--line) underline-offset-4 hover:decoration-current">
              Nothing came, or a wrong address
            </button>
          </div>
        ) : (
          <>
            <AuthHeading title="Forgot your password?">Type your email, and we send you a link to choose a new one.</AuthHeading>
            <form method="post" onSubmit={submit} className="space-y-4">
              <AuthField id="email" label="Email" type="email" autoComplete="email" first required />
              {problem && <AuthError problem={problem} />}
              <AuthSubmitButton pending={pending}>Send the link</AuthSubmitButton>
            </form>
          </>
        )}
      </AuthBody>
      <AuthBack href={signIn} />
    </>
  );
}

export function ResetPasswordForm({ token }: { token: string | null }) {
  const { pending, problem, submit } = useAuthForm("/sign-in?changed=1", (form) =>
    authClient.resetPassword({ newPassword: String(form.get("new-password")), token: token ?? "" }),
  );

  return (
    <>
      <AuthBody>
        {token ? (
          <>
            <AuthHeading title="Choose a new password">You will be signed out everywhere else.</AuthHeading>
            <form method="post" onSubmit={submit} className="space-y-4">
              <NewPassword id="new-password" label="New password" first />
              {problem && <AuthError problem={problem} />}
              <AuthSubmitButton pending={pending}>Change password</AuthSubmitButton>
            </form>
          </>
        ) : (
          <>
            <AuthHeading title="This link doesn’t work any more">
              A link can be used once and works for one hour. Your password is still the old one.
            </AuthHeading>
            <Link href="/forgot-password" className={`${primary} h-12! w-full`}>Send a new link</Link>
          </>
        )}
      </AuthBody>
      <AuthBack href="/sign-in" />
    </>
  );
}
