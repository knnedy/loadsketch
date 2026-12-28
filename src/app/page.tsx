import type { Metadata } from "next";
import Link from "next/link";
import { Brand, Mark } from "@/components/brand";
import { button, primary, secondary } from "@/components/buttons";
import { dots } from "@/components/diagram-preview";
import { ThemeButton } from "@/components/theme-button";
import { UserMenu } from "@/features/auth/components/user-menu";
import { LiveStage } from "@/features/home/components/live-stage";
import { OpenThis } from "@/features/home/components/open-this";
import { Pieces } from "@/features/home/components/pieces";
import { Systems } from "@/features/home/components/systems";
import { importDesign } from "@/features/projects/actions/project-actions";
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
      <div className={`relative h-[clamp(36rem,100svh,48rem)] overflow-hidden border-b sm:h-[clamp(40rem,100svh,52rem)] lg:h-[clamp(38rem,100svh,64rem)] ${dots}`}>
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
          <div data-words className="relative w-fit pt-3 sm:pt-8 lg:pt-5">
            {/* Thins out the dots behind the words. */}
            <div aria-hidden className="absolute -inset-x-8 -top-2 -bottom-6 -z-10 bg-(--canvas) opacity-85 blur-2xl" />
            <h1 className="text-hero font-semibold tracking-[-0.045em] lg:-ml-1 lg:whitespace-nowrap">
              Design a system. <br className="lg:hidden" />
              See where it breaks.
            </h1>
            <div className="mt-5 flex items-center gap-5 sm:mt-6">
              <div className="flex shrink-0 gap-2">
                <Link
                  href={user ? "/projects" : "/design"}
                  className={`${primary} h-11! px-5! text-sm!`}>
                  {user ? "Go to your projects" : "Start designing"}
                </Link>
                <OpenThis example={user ? "/projects?example=url-shortener#examples" : "/design?example=url-shortener"} />
              </div>
              {/* A phone needs the room for the design itself. */}
              <p className="max-w-80 max-sm:hidden text-sm leading-5 text-pretty text-muted-foreground">
                This one is live. Pause it, fix it or take a card down, and
                open it to go on from there.
              </p>
            </div>
          </div>
        </div>
      </div>
      <main>
        <section className="mx-auto w-full max-w-440 px-5 py-16 sm:px-8 sm:py-24">
          <h2 className="mb-8 max-w-240 text-display font-semibold tracking-tighter text-balance sm:mb-12">
            Start from a system people really build
          </h2>
          <Systems signedIn={!!user} />
        </section>
        <Pieces />
        <section className="relative overflow-hidden bg-(--deep) text-white [--mark-load:var(--deep-mark)] [--mark:var(--deep-mark)]">
          <Mark className="absolute -right-16 -bottom-24 size-96 sm:right-0 sm:-bottom-40 sm:size-160" />
          <div className="relative mx-auto w-full max-w-440 px-5 py-20 sm:px-8 sm:py-32">
            <h2 className="text-hero font-semibold tracking-[-0.045em]">Now draw yours.</h2>
            <p className="mt-5 max-w-110 text-base text-pretty text-white/80">
              Run it when you want to, or just download the picture. You only
              need an account to save it online and share the link.
            </p>
            <Link
              href={user ? "/projects" : "/design"}
              className={`${button} mt-8 h-11! w-fit bg-white px-5! text-(--deep) hover:bg-white/90 focus-visible:outline-white!`}>
              {user ? "Go to your projects" : "Start designing"}
            </Link>
          </div>
        </section>
      </main>
      <footer>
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
