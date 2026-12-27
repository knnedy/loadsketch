"use client";

import "./globals.css";
import { fonts } from "./fonts";
import { ErrorPage, type ErrorProps } from "@/components/error-page";

// Replaces the whole document when the layout itself fails, so it brings its
// own, in the theme the app starts with.
export default function GlobalError(props: ErrorProps) {
  return (
    <html lang="en" className={`${fonts} dark h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <title>Something broke | Loadsketch</title>
        <ErrorPage {...props} title="Something broke on our side">
          It isn’t anything you did. Try again, and if it still doesn’t
          work, give it a few minutes.
        </ErrorPage>
      </body>
    </html>
  );
}
