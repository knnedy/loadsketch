import Link from "next/link";

// Two parts and the link between them, which together make an L.
// `src/app/icon.svg` is the same drawing, so change both.
export function Mark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <path className="fill-none stroke-(--mark)" strokeWidth={4.4} d="M8 9V20.5A3.5 3.5 0 0 0 11.5 24H23" />
      <rect className="fill-(--mark)" x="2" y="2.5" width="12" height="12" rx="3.6" />
      <rect className="fill-(--mark-load)" x="18" y="18" width="12" height="12" rx="3.6" />
    </svg>
  );
}

// Always leads to the home page. Where there is little room the name is left
// out, everywhere or only on small screens.
export function Brand({ words = "always" }: { words?: "always" | "wide" | "never" }) {
  return (
    <Link
      href="/"
      aria-label="Surgescape, home page"
      className={`press flex h-9 w-fit shrink-0 items-center gap-2 rounded-lg text-sm font-semibold ${
        words === "always" ? "" : "min-w-9 justify-center px-2 hover:bg-(--hover)"
      }`}>
      <Mark className="size-5.5" />
      {words !== "never" && (
        <span className={words === "wide" ? "max-md:hidden" : ""}>Surgescape</span>
      )}
    </Link>
  );
}
