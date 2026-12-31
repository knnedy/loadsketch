import type { Metadata } from "next";
import Link from "next/link";
import { Monitor, Server } from "lucide-react";
import { Brand } from "@/components/brand";
import { secondary } from "@/components/buttons";
import { SiteFooter } from "@/components/site-footer";
import { ThemeButton } from "@/components/theme-button";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Surgescape keeps about you, where it is kept, who else is involved and how to delete it.",
  alternates: { canonical: "/privacy" },
};

const KEPT = [
  {
    when: "Without an account",
    browser: "Your design, light or dark, and the components you used last. Clearing your browser’s data erases them.",
    server: "Nothing of your design.",
  },
  {
    when: "With an account",
    browser: "One cookie that keeps you signed in, and the same small settings.",
    server:
      "Your name, your email, your designs with their earlier versions, and your templates. Your password is kept in a form that can’t be read back. For each place you sign in, also its internet address and the kind of browser.",
  },
  {
    when: "When you share without an account",
    browser: "The design is packed into the link itself, in a part that browsers never send to a server.",
    server: "Nothing. So we can’t take the link back either.",
  },
  {
    when: "When you share with an account",
    browser: "Nothing more.",
    server: "A short link. Anyone who has it sees the design as it is now, until you stop sharing it.",
  },
];

const OTHERS = [
  { who: "Vercel", does: "Runs this site. Like every host, it sees the internet address of each visit." },
  { who: "Neon", does: "Keeps the database with the accounts and the designs in them." },
  { who: "Resend", does: "Sends two kinds of email: to confirm your address, and to choose a new password." },
  { who: "Google", does: "Only if you choose to sign in with it. It tells us your name and email, and never sees your designs." },
];

const heading = "max-w-240 text-display font-semibold tracking-tighter text-balance";
const lead = "mt-4 max-w-160 text-base leading-6 text-pretty text-muted-foreground";
const band = "mx-auto w-full max-w-440 px-5 sm:px-8";
const link = "font-medium text-foreground underline decoration-(--line) underline-offset-3 hover:decoration-foreground";

export default function PrivacyPage() {
  return (
    <>
      <header className={`${band} flex h-16 items-center justify-between`}>
        <Brand />
        <div className="flex items-center gap-2">
          <ThemeButton />
          <Link href="/design" className={secondary}>Start designing</Link>
        </div>
      </header>
      <main>
        <section className={`${band} pt-6 pb-16 sm:pt-10 sm:pb-24`}>
          <h1 className={heading}>What we keep about you</h1>
          <p className={lead}>
            As little as we can. There are no ads and no visitor statistics, and nothing is sold.
            You can design without an account, and then your design never leaves your browser.
          </p>
          <div className="mt-8 overflow-hidden rounded-2xl border sm:mt-12">
            <div aria-hidden className="grid border-b text-base font-semibold max-lg:hidden lg:grid-cols-[17rem_1fr_1fr]">
              <span />
              <span className="flex items-center gap-2.5 border-l bg-card px-6 py-4">
                <Monitor className="size-5 text-primary" /> In your browser
              </span>
              <span className="flex items-center gap-2.5 border-l bg-(--canvas) px-6 py-4">
                <Server className="size-5 text-primary" /> On our server
              </span>
            </div>
            <div className="divide-y">
              {KEPT.map(({ when, browser, server }) => (
                <section key={when} className="grid lg:grid-cols-[17rem_1fr_1fr]">
                  <h2 className="px-5 pt-5 pb-3 text-base leading-6 font-semibold text-balance lg:px-6 lg:py-6">{when}</h2>
                  {[
                    { where: "In your browser", what: browser, ground: "bg-card" },
                    { where: "On our server", what: server, ground: "bg-(--canvas)" },
                  ].map(({ where, what, ground }) => (
                    <div key={where} className={`px-5 py-4 text-sm leading-5.5 text-pretty lg:border-l lg:px-6 lg:py-6 ${ground}`}>
                      <h3 className="mb-0.5 font-medium text-muted-foreground lg:sr-only">{where}</h3>
                      <p className="max-w-128">{what}</p>
                    </div>
                  ))}
                </section>
              ))}
            </div>
          </div>
        </section>
        <section className="border-y bg-card py-16 sm:py-24">
          <div className={band}>
            <h2 className={heading}>Who else is involved</h2>
            <p className={lead}>Surgescape is made by one person and uses these companies to run. They get what their job needs, and no more.</p>
            <dl className="mt-8 grid gap-x-10 gap-y-8 sm:mt-10 sm:grid-cols-2 xl:grid-cols-4">
              {OTHERS.map(({ who, does }) => (
                <div key={who}>
                  <dt className="text-base font-semibold">{who}</dt>
                  <dd className="mt-1.5 text-sm leading-5 text-pretty text-muted-foreground">{does}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <section className={`${band} py-16 sm:py-24`}>
          <h2 className={heading}>How to delete it</h2>
          <p className={lead}>
            <Link href="/settings" className={link}>Account settings</Link> has “Delete account”. It erases the
            account at once, with every design, earlier version, template and shared link. You don’t have to ask
            anyone. For a short while, the database’s own safety copy can still hold it.
          </p>
          <p className={lead}>
            A question, or something that isn’t right here?{" "}
            <a href={SITE.issues} className={link}>Ask on GitHub</a>. What you write there can be read by everyone.
            “This looks wrong” in the results of a run leads there too. Your design only goes along when you attach it.
          </p>
          <p className="mt-8 text-sm text-muted-foreground">Last changed on 30 December 2026.</p>
        </section>
      </main>
      <div className="border-t">
        <SiteFooter here="privacy" />
      </div>
    </>
  );
}
