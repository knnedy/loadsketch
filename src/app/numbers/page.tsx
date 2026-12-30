import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { primary, secondary } from "@/components/buttons";
import { SiteFooter } from "@/components/site-footer";
import { ThemeButton } from "@/components/theme-button";
import { bursts, components, designs, goals, groups, played, published, worst } from "@/features/numbers/agreement";
import { Closeness } from "@/features/numbers/components/closeness";
import { Comparison } from "@/features/numbers/components/comparison";
import { Sources } from "@/features/numbers/components/sources";
import { SITUATIONS } from "@/features/numbers/situations";
import { componentCatalog } from "@/lib/catalog/components";
import { kindOf } from "@/lib/topology/kinds";

export const metadata: Metadata = {
  title: "How the numbers are made",
  description:
    "Loadsketch checks its runs against a simulation that follows every single request. See how close the two are, where the starting numbers come from, and what is left out.",
  alternates: { canonical: "/numbers" },
};

const looks = Object.fromEntries(
  SITUATIONS.flatMap(({ parts }) => parts).map(({ id }) => {
    const { icon, category } = componentCatalog.find((item) => item.id === id)!;
    return [id, { icon, kind: kindOf(category) }];
  }),
);

const burstsOff = Math.round((bursts.ours - bursts.each) * 100);

const LEFT_OUT = [
  {
    what: "Small bursts",
    means: `Traffic arrives evenly here. Real requests come in bunches. A server that is 80% busy with nowhere to wait answers ${Math.round(bursts.each * 100)}% when every request is followed, and we say ${Math.round(bursts.ours * 100)}%. With a waiting line the two agree.`,
  },
  {
    what: "Distance and size",
    means: "A link takes no time, and every request weighs the same. Calls between continents and large files take longer than we show.",
  },
  {
    what: "Popular items",
    means: "A cache is asked for everything equally often. In real life a few things are asked for most, so an empty cache recovers sooner at first.",
  },
  {
    what: "A new main database",
    means: "When a copy of a database goes down, it is one that only reads. Switching over to a new main copy isn't modelled.",
  },
  {
    what: "Old data",
    means: "Read copies and caches can be behind. We count how many requests get an answer, not whether it is the latest one.",
  },
  {
    what: "Pauses in a queue",
    means: "A job that fails is tried again at once, for as long as it takes. Real queues wait a while, and set a job aside after a number of tries.",
  },
  {
    what: "Scaling on anything but work",
    means: "New copies come when the others are busy working. A server that is full of requests that only wait doesn't get more, as with the usual rule in Kubernetes.",
  },
  {
    what: "Checks that see slowness",
    means: "A load balancer leaves out a server that is down. One that is slow or fails now and then stays in use.",
  },
];

const heading = "max-w-240 text-display font-semibold tracking-tighter text-balance";
const lead = "mt-4 max-w-160 text-base leading-6 text-pretty text-muted-foreground";
const band = "mx-auto w-full max-w-440 px-5 sm:px-8";

export default function NumbersPage() {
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
          <h1 className={heading}>How the numbers are made</h1>
          <p className={`${lead} mb-8 sm:mb-10`}>
            A run moves average traffic through your design, ten times a second.
            To see if that is right, we also follow every single request through
            the same design, and lay one over the other.
          </p>
          <Comparison runs={played} looks={looks} />
        </section>
        <section className="border-y bg-card py-16 sm:py-24">
          <div className={band}>
            <h2 className={heading}>
              Within {worst("answered")} points, in {designs} of {designs + 1} designs
            </h2>
            <p className={lead}>
              That is for the part of the requests that gets an answer. The last
              design is {burstsOff} points off, because its server has nowhere for
              requests to wait. Times are harder: the typical one is up to{" "}
              {worst("typical")}% off, and the slowest 1% up to {worst("slowest")}%.
            </p>
            <p className={`${lead} mb-8`}>
              Following every request is a simulation too. It knows the design, but
              not the code that runs in it. Each dot is one small design.
            </p>
            <Closeness groups={groups} />
            <h3 className="mt-12 text-xl font-semibold tracking-tight sm:mt-16">Does it reach a goal?</h3>
            <p className="mt-2 max-w-160 text-base leading-6 text-pretty text-muted-foreground">
              We asked every design {goals.each} questions like “do 99% get an answer
              within 300 ms?”. Each yes and each no was right. {goals.close}% were too close to
              call, and then we say so.
            </p>
          </div>
        </section>
        <section className={`${band} py-16 sm:py-24`}>
          <h2 className={heading}>Where the starting numbers come from</h2>
          <p className={`${lead} mb-8`}>
            For {published.length} of the {components} components we go by a limit or a
            speed test their maker publishes, read in December 2026. What they don’t
            publish is our estimate, for one small server unless it says otherwise.
            You can change every one of them.
          </p>
          <Sources items={published} />
        </section>
        <section className="border-t bg-card py-16 sm:py-24">
          <div className={band}>
            <h2 className={heading}>What it leaves out</h2>
            <dl className="mt-8 grid gap-x-10 gap-y-8 sm:mt-10 sm:grid-cols-2 xl:grid-cols-4">
              {LEFT_OUT.map(({ what, means }) => (
                <div key={what}>
                  <dt className="text-base font-semibold">{what}</dt>
                  <dd className="mt-1.5 text-sm leading-5 text-pretty text-muted-foreground">{means}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <section className={`${band} flex flex-wrap items-center justify-between gap-x-10 gap-y-6 border-t py-12 sm:py-16`}>
          <p className="max-w-160 text-xl font-semibold tracking-tight text-pretty">
            So use it to see what breaks first, and why. Before you spend money on
            it, measure the real thing.
          </p>
          <Link href="/design" className={`${primary} h-11! px-5!`}>Start designing</Link>
        </section>
      </main>
      <div className="border-t">
        <SiteFooter numbers={false} />
      </div>
    </>
  );
}
