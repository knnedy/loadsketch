"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { primary } from "@/components/controls";

export function AuthHeading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-3xl leading-9 font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-pretty text-muted-foreground">{children}</p>
    </div>
  );
}

export function AuthField({
  id,
  label,
  hint,
  type = "text",
  ...props
}: ComponentProps<"input"> & { id: string; label: string; hint?: ReactNode }) {
  const [shown, setShown] = useState(false);
  const secret = type === "password";
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium">{label}</label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={secret && shown ? "text" : type}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={`h-11 w-full rounded-lg border bg-(--well) px-3 text-base transition-colors hover:border-(--line) focus-visible:-outline-offset-1! sm:text-sm ${secret ? "pr-12" : ""}`}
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

export function AuthError({ message }: { message: string }) {
  return (
    <p role="alert" className="flex gap-2 rounded-lg bg-(--hot-tint) px-3 py-2.5 text-[13px] leading-4.5 text-(--hot)">
      <CircleAlert className="mt-px size-4 shrink-0" />
      {message}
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
      className={`${primary} h-11! w-full text-sm! disabled:cursor-wait disabled:opacity-70`}>
      {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" />}
      {children}
    </button>
  );
}

export function AuthSwitch({
  question,
  href,
  children,
}: {
  question: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <p className="mt-6 text-center text-sm text-muted-foreground">
      {question}{" "}
      <Link href={href} className="font-medium text-primary hover:underline">{children}</Link>
    </p>
  );
}
