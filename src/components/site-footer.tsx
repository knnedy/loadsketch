import Link from "next/link";
import { SITE } from "@/lib/site";

const link = "font-medium text-foreground underline decoration-(--line) underline-offset-3 hover:decoration-foreground";

export function SiteFooter({ here }: { here?: "numbers" | "privacy" }) {
  return (
    <footer className="mx-auto flex w-full max-w-440 flex-wrap justify-between gap-x-8 gap-y-2 px-5 py-6 text-sm leading-5 text-pretty text-muted-foreground sm:px-8">
      <p>
        Runs model average traffic, not single requests, so treat the numbers as estimates.
        {here !== "numbers" && (
          <>
            {" "}
            <Link href="/numbers" className={link}>How the numbers are made</Link>
          </>
        )}
      </p>
      <p>
        {here !== "privacy" && (
          <>
            <Link href="/privacy" className={link}>Privacy</Link>
            <span aria-hidden className="mx-2">·</span>
          </>
        )}
        Made by <a href={SITE.author.url} className={link}>{SITE.author.name}</a>
      </p>
    </footer>
  );
}
