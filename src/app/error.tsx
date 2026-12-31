"use client";

import { ErrorPage, type ErrorProps } from "@/components/error-page";

export default function RootError(props: ErrorProps) {
  return (
    <ErrorPage {...props} title="Something broke on our side">
      It isn’t anything you did. Try again, and if it still doesn’t
      work, give it a few minutes.
    </ErrorPage>
  );
}
