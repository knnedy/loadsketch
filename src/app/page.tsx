import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { primary, secondary } from "@/components/buttons";
import { dots } from "@/components/diagram-preview";
import { ThemeButton } from "@/components/theme-button";
import { UserMenu } from "@/features/auth/components/user-menu";
import { LiveStage } from "@/features/home/components/live-stage";
import { OpenThis } from "@/features/home/components/open-this";
import { Systems } from "@/features/home/components/systems";
import { importDesign } from "@/features/projects/actions/project-actions";
import { componentCatalog } from "@/lib/catalog/components";
import { SITE } from "@/lib/site";
import { findUser } from "@/server/session";

export const metadata: Metadata = {
  title: { absolute: SITE.title },
  alternates: { canonical: "/" },
};

export default async function Home() {
  const user = await findUser();
  return (
    <>
      <div className={`relative h-228 overflow-hidden border-b sm:h-[clamp(46rem,100dvh,64rem)] ${dots}`}>
        <LiveStage saveCopy={user ? importDesign : undefined} />
        <div className="pointer-events-none relative z-10 px-5 *:pointer-events-auto sm:px-8">
          <header className="flex h-16 items-center justify-between">
            <Brand />
            <div className="flex items-center gap-2">
              <ThemeButton />
              {user ? (
                <UserMenu user={user} named />
              ) : (
                <Link href="/sign-in" className={secondary}>Sign in</Link>
              )}
            </div>
          </header>
          <div className="relative w-fit pt-5 sm:pt-8">
            {/* Thins out the dots behind the words. */}
            <div aria-hidden className="absolute -inset-x-8 -top-2 -bottom-6 -z-10 bg-(--canvas) opacity-85 blur-2xl" />
            <h1 className="text-hero font-semibold tracking-[-0.045em]">
              Design a system.
              <br />
              See where it breaks.
            </h1>
            <div className="mt-6 flex items-center gap-5 max-sm:flex-col max-sm:items-start max-sm:gap-4">
              <div className="flex shrink-0 gap-2">
                <Link
                  href={user ? "/projects" : "/design"}
                  className={`${primary} h-11! px-5! text-sm!`}>
                  {user ? "Go to your projects" : "Start designing"}
                </Link>
                <OpenThis example={user ? "/projects?example=url-shortener#examples" : "/design?example=url-shortener"} />
              </div>
              <p className="max-w-80 text-sm leading-5 text-pretty text-muted-foreground">
                This one is live. Pause it, fix it or take a card down, and
                open it to go on from there.
              </p>
            </div>
          </div>
        </div>
      </div>
      <main className="mx-auto w-full max-w-440 flex-1 px-5 py-20 sm:px-8 sm:py-28">
        <h2 className="max-w-200 text-display font-semibold tracking-tighter text-balance">
          Start from a real system, or from nothing
        </h2>
        <p className="mt-4 mb-10 max-w-150 text-base leading-6 text-pretty text-muted-foreground sm:mb-14">
          {componentCatalog.length} components, most with the logo you know. Run
          it when you want to, or just download the picture and share the link.
        </p>
        <Systems signedIn={!!user} />
      </main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-440 flex-wrap justify-between gap-x-8 gap-y-2 px-5 py-6 text-sm leading-5 text-pretty text-muted-foreground sm:px-8">
          <p>
            Runs model average traffic, not single requests, so treat the
            numbers as estimates.
          </p>
          <p>
            Made by{" "}
            <a href={SITE.author.url} className="font-medium text-foreground underline decoration-(--line) underline-offset-3 hover:decoration-foreground">
              {SITE.author.name}
            </a>
          </p>
        </div>
      </footer>
    </>
  );
}
