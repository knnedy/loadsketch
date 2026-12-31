"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Strands } from "./strands";
import { listOf, type Kept, type WaysIn } from "./account-parts";
import { DeleteRow, EmailRow, GoogleRow, NameRow, PasswordRow } from "./account-rows";
import { problemFrom, type GoogleState } from "./auth-form-parts";
import type { AppUser } from "./user-menu";

type RowName = "name" | "email" | "password" | "google";

// Whose account this is, with the same lines as the page they signed in on.
function Card({ user, since, kept }: { user: AppUser; since: string; kept: Kept }) {
  const name = user.name || user.email;
  return (
    <div className="dark deep-card relative isolate flex min-h-64 flex-col overflow-hidden rounded-2xl p-6 text-foreground lg:min-h-88">
      {/* Beside the letter and above the name, so nothing has to be read through it. */}
      <div aria-hidden className="absolute top-0 right-0 left-24 -z-10 h-36 lg:h-52">
        <Strands fit="xMinYMid" />
      </div>
      <span aria-hidden className="grid size-16 place-items-center rounded-xl bg-primary text-title font-semibold text-primary-foreground">
        {name.charAt(0).toUpperCase()}
      </span>
      <div className="mt-auto pt-10">
        <h1 className="line-clamp-2 text-title leading-8 font-semibold tracking-tight wrap-anywhere">{name}</h1>
        <p className="mt-2 text-sm leading-5">
          Here since {since}
          <br />
          {listOf(kept) || "Nothing kept yet"}
        </p>
      </div>
    </div>
  );
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section>
      {title && <h2 className="mb-3 text-base font-semibold">{title}</h2>}
      <div className="divide-y overflow-hidden rounded-xl border bg-(--card) text-sm">{children}</div>
    </section>
  );
}

export function AccountSettings({
  user,
  confirmed,
  since,
  kept,
  waysIn,
  google,
  canEmail,
  error,
}: {
  user: AppUser;
  confirmed: boolean;
  since: string;
  kept: Kept;
  waysIn: WaysIn;
  google: GoogleState;
  canEmail: boolean;
  // What a link in an email or Google sent back, when it didn't work.
  error?: string;
}) {
  const [open, setOpen] = useState<RowName | null>(null);
  const row = (name: RowName) => ({
    open: open === name,
    onOpen: () => setOpen(name),
    onClose: () => setOpen((now) => (now === name ? null : now)),
  });
  const back = problemFrom(error);
  const fromEmail = error === error?.toUpperCase();

  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 content-start gap-8 px-4 py-6 sm:px-8 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-12 lg:py-14">
      <div className="lg:sticky lg:top-28 lg:self-start">
        <Card user={user} since={since} kept={kept} />
        <Link href="/projects" className="group mt-3 flex h-11 items-center justify-between rounded-lg px-3 text-sm font-medium hover:bg-(--hover)">
          Your projects
          <ArrowRight aria-hidden className="size-4 text-muted-foreground transition-transform duration-(--quick) group-hover:translate-x-0.5 motion-reduce:transition-none" />
        </Link>
      </div>
      <div className="min-w-0 space-y-9">
        <Group title="About you">
          <NameRow {...row("name")} name={user.name} />
          <EmailRow
            {...row("email")}
            email={user.email}
            confirmed={confirmed}
            canEmail={canEmail}
            hasPassword={waysIn.password}
            back={fromEmail ? back : null}
          />
        </Group>
        <Group title="Signing in">
          <PasswordRow {...row("password")} email={user.email} set={waysIn.password} canEmail={canEmail} />
          {(google !== "off" || waysIn.google !== null) && (
            <GoogleRow state={google} connection={waysIn.google} only={!waysIn.password} back={fromEmail ? null : back} />
          )}
        </Group>
        <Group>
          <DeleteRow email={user.email} kept={kept} hasPassword={waysIn.password} />
        </Group>
      </div>
    </main>
  );
}
