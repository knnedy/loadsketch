import type { Metadata } from "next";
import { countKept, findWaysIn } from "@/server/account";
import { canEmail, googleState } from "@/server/services";
import { requireSession } from "@/server/session";
import { AccountSettings } from "@/features/auth/components/account-settings";
import { ProjectsHeader } from "@/features/projects/components/projects-header";

export const metadata: Metadata = { title: "Account settings", robots: { index: false } };

const day = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const { user } = await requireSession("/settings");
  const [{ error }, kept, waysIn] = await Promise.all([searchParams, countKept(user.id), findWaysIn(user.id)]);
  const { name, email, emailVerified, createdAt } = user;
  return (
    <div className="flex flex-1 flex-col">
      <ProjectsHeader user={{ name, email }} />
      <AccountSettings
        user={{ name, email }}
        confirmed={emailVerified}
        since={day.format(createdAt)}
        kept={kept}
        waysIn={waysIn}
        google={googleState}
        canEmail={canEmail}
        error={typeof error === "string" ? error : undefined}
      />
    </div>
  );
}
