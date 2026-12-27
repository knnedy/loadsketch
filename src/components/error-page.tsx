"use client";

import { useEffect, type ReactNode } from "react";
import { primary } from "./buttons";
import { MessagePage } from "./message-page";

export interface ErrorProps {
  error: unknown;
  retry: () => void;
}

// The code is the only part of a server error that reaches the browser. It
// finds the full message in the server's log.
const codeOf = (error: unknown) =>
  error instanceof Error && "digest" in error ? String(error.digest) : undefined;

export function ErrorPage({
  error,
  retry,
  title,
  children,
  other,
}: ErrorProps & {
  title: string;
  children: ReactNode;
  other?: ReactNode;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <MessagePage
      number="500"
      title={title}
      code={codeOf(error)}
      action={
        <>
          <button type="button" onClick={() => retry()} className={`${primary} h-11! px-5! text-sm!`}>
            Try again
          </button>
          {other}
        </>
      }>
      {children}
    </MessagePage>
  );
}
