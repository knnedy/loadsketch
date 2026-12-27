import type { ReactNode } from "react";
import Link from "next/link";
import { Waypoints } from "lucide-react";
import { UserMenu, type AppUser } from "@/features/auth/components/user-menu";

export function ProjectsHeader({
  user,
  children,
}: {
  user: AppUser;
  children?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-13 shrink-0 items-center justify-between border-b bg-background px-5 sm:px-8">
      <Link href="/projects" className="flex items-center gap-2 rounded-md text-sm font-semibold">
        <Waypoints className="size-5 text-primary" />
        Faultscape
      </Link>
      <div className="flex items-center gap-3">
        {children}
        <UserMenu user={user} />
      </div>
    </header>
  );
}
