import type { ReactNode } from "react";
import Link from "next/link";
import { Waypoints } from "lucide-react";
import { dots } from "./diagram-preview";
import { Numerals } from "./numerals";

// For when there is nothing to show. The number is the page, and it works like
// everything else here: it can be moved and broken.
export function MessagePage({
  number,
  title,
  code,
  children,
  action,
}: {
  number: "404" | "500";
  title: string;
  code?: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <div className={`flex min-h-dvh flex-1 flex-col overflow-x-clip ${dots}`}>
      <header className="px-5 pt-5 sm:px-8">
        <Link href="/" className="flex w-fit items-center gap-2 rounded-md text-sm font-semibold">
          <Waypoints className="size-5 text-primary" />
          Faultscape
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-312 flex-1 flex-col justify-center gap-y-10 px-5 py-8 sm:px-8">
        <div className="mx-auto w-full max-w-[min(100%,145dvh)]">
          <Numerals text={number} />
        </div>
        <div className="flex items-end justify-between gap-x-12 gap-y-6 max-md:flex-col max-md:items-start">
          <div className="bg-(--canvas)">
            <h1 className="text-3xl leading-[1.08] font-semibold tracking-tighter text-balance sm:text-5xl">
              {title}
            </h1>
            <p className="mt-3 max-w-125 text-base leading-6 text-pretty text-muted-foreground">
              {children}
            </p>
            {code && (
              <p className="mt-3 text-xs text-muted-foreground">
                Error code <span className="font-mono text-foreground">{code}</span>
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">{action}</div>
        </div>
      </main>
    </div>
  );
}
