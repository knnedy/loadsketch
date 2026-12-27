import Link from "next/link";

// A card split along a link, with one half slipped: a system with a fault.
// `src/app/icon.svg` is the same drawing, so change both.
export function Mark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <path className="fill-(--mark)" d="M2.5 8.1A5.6 5.6 0 0 1 8.1 2.5L18.6 2.5A1.1 1.1 0 0 1 19.7 3.6L19.7 11.3A3.2 3.2 0 0 1 16.5 14.5L12.5 14.5A3.2 3.2 0 0 0 9.3 17.7L9.3 24.4A1.1 1.1 0 0 1 8.2 25.5L8.1 25.5A5.6 5.6 0 0 1 2.5 19.9Z" />
      <path className="fill-(--mark-slipped)" d="M29.5 23.9A5.6 5.6 0 0 1 23.9 29.5L13.4 29.5A1.1 1.1 0 0 1 12.3 28.4L12.3 20.7A3.2 3.2 0 0 1 15.5 17.5L19.5 17.5A3.2 3.2 0 0 0 22.7 14.3L22.7 7.6A1.1 1.1 0 0 1 23.8 6.5L23.9 6.5A5.6 5.6 0 0 1 29.5 12.1Z" />
    </svg>
  );
}

// Always leads to the home page. Where there is little room the name is left
// out, everywhere or only on small screens.
export function Brand({ words = "always" }: { words?: "always" | "wide" | "never" }) {
  return (
    <Link
      href="/"
      aria-label="Faultscape, home page"
      className={`press flex h-9 w-fit shrink-0 items-center gap-2 rounded-lg text-sm font-semibold ${
        words === "always" ? "" : "min-w-9 justify-center px-2 hover:bg-(--hover)"
      }`}>
      <Mark className="size-5.5" />
      {words !== "never" && (
        <span className={words === "wide" ? "max-md:hidden" : ""}>Faultscape</span>
      )}
    </Link>
  );
}
