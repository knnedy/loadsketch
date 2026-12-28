"use client";

import { useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { Mark } from "@/components/brand";
import { primary } from "@/components/controls";

export interface AuthProblem {
  text: string;
  // They have an account already, so the other page is the way on.
  signIn?: boolean;
}

const problems: Record<string, AuthProblem> = {
  INVALID_EMAIL_OR_PASSWORD: { text: "That email and password don’t go together. Check both and try again." },
  USER_ALREADY_EXISTS: { text: "This email already has an account.", signIn: true },
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: { text: "This email already has an account.", signIn: true },
};
const UNREACHED: AuthProblem = { text: "Couldn’t reach the server. Check your connection and try again." };

type Answer = { error: { code?: string; message?: string; status?: number } | null };

// Sends the form, and goes on once it is accepted. It stays busy until the next
// page is there, so nobody presses twice.
export function useAuthForm(redirectTo: string, send: (form: FormData) => Promise<Answer>) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<AuthProblem | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setProblem(null);
    setPending(true);
    const answer = await send(form).catch(() => null);
    if (answer && !answer.error) {
      router.push(redirectTo);
      router.refresh();
      return;
    }
    const error = answer?.error;
    setPending(false);
    setProblem(
      error?.status === 429
        ? { text: "Too many tries. Wait a minute, then try again." }
        : error?.message
          ? (problems[error.code ?? ""] ?? { text: error.message })
          : UNREACHED,
    );
  }

  return { pending, problem, submit };
}

// The mark leads home, and the way to the other page is right under the title.
export function AuthHeading({
  title,
  question,
  href,
  link,
}: {
  title: string;
  question: string;
  href: string;
  link: string;
}) {
  return (
    <div className="mb-8 flex flex-col items-center text-center">
      <Link href="/" aria-label="Loadsketch, home" className="press rounded-xl">
        <Mark className="size-11" />
      </Link>
      <h1 className="mt-6 text-title leading-9 font-semibold tracking-tight">{title}</h1>
      <p className="mt-1.5 text-sm leading-5 text-muted-foreground">
        {question}{" "}
        <Link href={href} className="relative font-medium text-foreground underline decoration-(--line) after:absolute after:-inset-x-2 after:-inset-y-3 underline-offset-4 hover:decoration-current">
          {link}
        </Link>
      </p>
    </div>
  );
}

export function AuthField({
  id,
  label,
  hint,
  type = "text",
  first = false,
  ...props
}: ComponentProps<"input"> & { id: string; label: string; hint?: ReactNode; first?: boolean }) {
  const [shown, setShown] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // Unlike `autoFocus`, it leaves someone alone who is typing already.
  useEffect(() => {
    if (first && document.activeElement === document.body) input.current?.focus();
  }, [first]);
  const secret = type === "password";
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium">{label}</label>
      <div className="relative">
        <input
          ref={input}
          id={id}
          name={id}
          type={secret && shown ? "text" : type}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={`h-11 w-full rounded-lg border border-(--field) bg-(--raised) px-3.5 text-base transition-colors hover:border-muted-foreground focus-visible:-outline-offset-1! sm:text-sm ${secret ? "pr-12" : ""}`}
          {...props}
        />
        {secret && (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? "Hide password" : "Show password"}
            className="press absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-(--hover) hover:text-foreground">
            {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

export function AuthError({ problem, signIn }: { problem: AuthProblem; signIn: string }) {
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
      className={`${primary} h-11! w-full rounded-lg! text-sm! disabled:cursor-wait disabled:opacity-70`}>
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
