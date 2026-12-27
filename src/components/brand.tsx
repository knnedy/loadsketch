import Link from "next/link";

// An L that is also the two axes of a chart, with traffic climbing in it.
// `src/app/icon.svg` is the same drawing, so change both.
export function Mark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <path className="fill-(--mark)" d="M2.5 6.2A3.7 3.7 0 0 1 9.9 6.2V18.9A3.2 3.2 0 0 0 13.1 22.1H25.8A3.7 3.7 0 0 1 25.8 29.5H9A6.5 6.5 0 0 1 2.5 23Z" />
      <path className="fill-(--mark-load)" d="M12.7 17.7A1.6 1.6 0 0 1 14.2 16.1C21.2 15.6 19 2.5 25.6 2.5A3.9 3.9 0 0 1 29.5 6.4V15.8A3.5 3.5 0 0 1 26 19.3H14.3A1.6 1.6 0 0 1 12.7 17.7Z" />
    </svg>
  );
}

// Always leads to the home page. Where there is little room the name is left
// out, everywhere or only on small screens.
export function Brand({ words = "always" }: { words?: "always" | "wide" | "never" }) {
  return (
    <Link
      href="/"
      aria-label="Loadsketch, home page"
      className={`press flex h-9 w-fit shrink-0 items-center gap-2 rounded-lg text-sm font-semibold ${
        words === "always" ? "" : "min-w-9 justify-center px-2 hover:bg-(--hover)"
      }`}>
      <Mark className="size-5.5" />
      {words !== "never" && (
        <span className={words === "wide" ? "max-md:hidden" : ""}>Loadsketch</span>
      )}
    </Link>
  );
}
