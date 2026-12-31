"use client";

import { useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { primary, secondary } from "@/components/buttons";
import { authClient } from "@/lib/auth-client";
import "./field.css";

export interface AuthProblem {
  text: string;
  // They have an account already, so the other page is the way on.
  signIn?: boolean;
}

const problems: Record<string, AuthProblem> = {
  INVALID_EMAIL_OR_PASSWORD: { text: "That email and password don’t go together. Check both and try again." },
  INVALID_PASSWORD: { text: "That isn’t your password. Check it and try again." },
  SESSION_EXPIRED: { text: "To be sure it is you, sign out and in again first." },
  SESSION_NOT_FRESH: { text: "To be sure it is you, sign out and in again first." },
  INVALID_TOKEN: { text: "This link has been used or has run out. Ask for a new one." },
  USER_ALREADY_EXISTS: { text: "This email already has an account.", signIn: true },
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: { text: "This email already has an account.", signIn: true },
};
// What Google or a link in an email sends back in the address.
const returned: Record<string, string> = {
  access_denied: "You closed the Google window before it was done. Try again, or use your email.",
  account_not_linked: "This email already has an account with a password. Sign in with that, and connect Google in your settings.",
  "email_doesn't_match": "That Google account has a different email. Pick the one with the email you use here.",
  account_already_linked_to_different_user: "That Google account belongs to another Loadsketch account.",
  TOKEN_EXPIRED: "That link has run out. Ask for a new one.",
  INVALID_TOKEN: "That link has been used or has run out. Ask for a new one.",
};
export const problemFrom = (code: string | undefined) =>
  code === undefined ? null : (returned[code] ?? "That didn’t work. Try again.");

const UNREACHED: AuthProblem = { text: "Couldn’t reach the server. Check your connection and try again." };

export type Answer = { error: { code?: string; message?: string; status?: number } | null };

// What to say about an answer, or null when all is well.
export function problemOf(answer: Answer | null): AuthProblem | null {
  if (answer && !answer.error) return null;
  const error = answer?.error;
  if (error?.status === 429) return { text: "Too many tries. Wait a minute, then try again." };
  return error?.message ? (problems[error.code ?? ""] ?? { text: error.message }) : UNREACHED;
}

// Sends the form, and goes on once it is accepted. It stays busy until the next
// page is there, so nobody presses twice. Without a next page it is ready again.
export function useAuthForm(redirectTo: string | null, send: (form: FormData) => Promise<Answer>) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<AuthProblem | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setProblem(null);
    setPending(true);
    const answer = await send(form).catch(() => null);
    const wrong = problemOf(answer);
    if (!wrong && redirectTo !== null) {
      router.push(redirectTo);
      router.refresh();
      return;
    }
    setPending(false);
    setProblem(wrong);
  }

  return { pending, problem, submit };
}

// The title, and one line about what is behind it.
export function AuthHeading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-7">
      <h1 className="text-title leading-9 font-semibold tracking-tight text-balance">{title}</h1>
      <p className="mt-1.5 text-sm leading-5 text-pretty text-muted-foreground">{children}</p>
    </div>
  );
}

export function AuthBody({ children }: { children: ReactNode }) {
  return <div className="px-5 pt-8 pb-8 sm:px-9 sm:pt-9">{children}</div>;
}

const textLink = "font-medium text-foreground underline decoration-(--line) underline-offset-4 hover:decoration-current";

// The way to the other page, at the foot of the panel.
export function AuthOther({ question, href, link }: { question: string; href: string; link: string }) {
  return (
    <p className="border-t bg-(--well) px-5 py-4.5 text-center text-sm text-muted-foreground max-sm:flex-1">
      {question} <Link href={href} className={textLink}>{link}</Link>
    </p>
  );
}

export function AuthBack({ href }: { href: string }) {
  return (
    <p className="border-t bg-(--well) px-5 py-4.5 text-center text-sm max-sm:flex-1">
      <Link href={href} className="inline-flex items-center gap-1.5 font-medium hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        Back to sign in
      </Link>
    </p>
  );
}

export function GoogleLogo({ className = "size-4.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className}>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export type GoogleState = "ready" | "unset" | "off";
export const NO_GOOGLE = "Google isn’t set up on this server yet. Use your email for now.";

// The quickest way in, so it comes first.
export function AuthGoogle({ state, redirectTo }: { state: GoogleState; redirectTo: string }) {
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (state === "off") return null;

  async function start() {
    if (state === "unset") return setProblem(NO_GOOGLE);
    setProblem(null);
    setPending(true);
    const answer = await authClient.signIn
      .social({
        provider: "google",
        callbackURL: redirectTo,
        errorCallbackURL: `/sign-in?redirect=${encodeURIComponent(redirectTo)}`,
      })
      .catch(() => null);
    const wrong = problemOf(answer);
    // It stays busy while Google opens.
    if (!wrong) return;
    setPending(false);
    setProblem(wrong.text);
  }

  return (
    <>
      <button type="button" onClick={start} disabled={pending} className={`${secondary} h-12! w-full gap-3! border-(--line)! disabled:cursor-wait`}>
        {pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <GoogleLogo />}
        Continue with Google
      </button>
      {problem && <div className="mt-3"><AuthError problem={{ text: problem }} /></div>}
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        or with your email
      </div>
    </>
  );
}

// Fields that belong together, as one box.
export function AuthFields({ children }: { children: ReactNode }) {
  return <div className="auth-fields">{children}</div>;
}

export function AuthField({
  id,
  label,
  hint,
  type = "text",
  first = false,
  ...props
}: ComponentProps<"input"> & {
  id: string;
  label: string;
  hint?: ReactNode;
  first?: boolean;
}) {
  const [shown, setShown] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // Unlike `autoFocus`, it leaves someone alone who is typing already.
  useEffect(() => {
    if (first && document.activeElement === document.body) input.current?.focus();
  }, [first]);
  const secret = type === "password";
  return (
    <div>
      <div className="auth-field relative">
        <input
          ref={input}
          id={id}
          name={id}
          type={secret && shown ? "text" : type}
          placeholder=" "
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={`relative block w-full rounded-lg border border-(--field) bg-(--raised) text-base transition-colors hover:border-muted-foreground sm:text-sm ${secret ? "pr-13!" : ""}`}
          {...props}
        />
        <label htmlFor={id} className="z-1 text-base leading-5 text-muted-foreground sm:text-sm">{label}</label>
        {secret && (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? "Hide password" : "Show password"}
            className="press absolute top-2.5 right-2.5 z-2 grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-(--hover) hover:text-foreground">
            {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-2 text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

export function AuthError({ problem, signIn = "/sign-in" }: { problem: AuthProblem; signIn?: string }) {
  return (
    <p role="alert" className="flex gap-2 rounded-lg bg-(--hot-tint) px-3 py-2.5 text-sm leading-4.5 text-(--hot)">
      <CircleAlert className="mt-px size-4 shrink-0" />
      <span>
        {problem.text}
        {problem.signIn && (
          <>
            {" "}
            <Link href={signIn} className="font-medium underline underline-offset-2">Sign in instead</Link>
          </>
        )}
      </span>
    </p>
  );
}

export function AuthSubmitButton({
  pending,
  children,
}: {
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      className={`${primary} h-12! w-full disabled:cursor-wait disabled:opacity-70`}>
      {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" />}
      {children}
    </button>
  );
}

// For someone who was designing without an account.
export function AuthKeeps({ redirectTo }: { redirectTo: string }) {
  if (!redirectTo.startsWith("/design")) return null;
  return (
    <p className="mt-4 text-center text-sm text-muted-foreground">The design you have open comes with you.</p>
  );
}
