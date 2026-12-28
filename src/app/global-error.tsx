"use client";

import "./globals.css";
import { useSyncExternalStore } from "react";
import { fonts } from "./fonts";
import { ErrorPage, type ErrorProps } from "@/components/error-page";

// What someone switched to, or else what the device has. Storage can be blocked.
function isDark() {
  let chosen: string | null = null;
  try {
    chosen = localStorage.getItem("theme");
  } catch {}
  if (chosen === "dark" || chosen === "light") return chosen === "dark";
  return matchMedia("(prefers-color-scheme: dark)").matches;
}

const never = () => () => {};

// Replaces the whole document when the layout itself fails, so it brings its own.
export default function GlobalError(props: ErrorProps) {
  const dark = useSyncExternalStore(never, isDark, () => false);
  return (
    <html lang="en" className={`${fonts} ${dark ? "dark" : ""} h-full antialiased`}>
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
