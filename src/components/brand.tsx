import Link from "next/link";
import { Waypoints } from "lucide-react";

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
      <Waypoints className="size-5 text-primary" />
      {words !== "never" && (
        <span className={words === "wide" ? "max-md:hidden" : ""}>Faultscape</span>
      )}
    </Link>
  );
}
