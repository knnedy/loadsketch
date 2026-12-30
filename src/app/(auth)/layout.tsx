import Link from "next/link";
import { Mark } from "@/components/brand";
import { Strands } from "@/features/auth/components/strands";

// On a phone the ground is a band at the top, and the form is a sheet below it.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="deep-ground relative isolate flex flex-1 flex-col overflow-hidden">
      <div aria-hidden className="absolute top-0 right-0 left-36 -z-10 h-44 sm:left-0 sm:h-full">
        <Strands moving />
      </div>
      <header className="dark px-5 pt-5 sm:px-8 sm:pt-7">
        <Link
          href="/"
          aria-label="Loadsketch, home page"
          className="press flex h-9 w-fit items-center gap-2.5 rounded-lg text-base font-semibold tracking-tight text-foreground">
          <Mark className="size-6.5" />
          Loadsketch
        </Link>
      </header>
      <main className="flex flex-1 flex-col pt-16 sm:items-center sm:justify-center sm:px-5 sm:pt-6 sm:pb-22">
        <div className="flex w-full flex-1 flex-col overflow-hidden rounded-t-2xl bg-(--card) shadow-high sm:max-w-105 sm:flex-none sm:rounded-2xl">
          {children}
        </div>
      </main>
    </div>
  );
}
