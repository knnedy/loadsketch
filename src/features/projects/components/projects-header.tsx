import type { ReactNode } from "react";
import { Brand } from "@/components/brand";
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
      <Brand />
      <div className="flex items-center gap-2">
        {children}
        <UserMenu user={user} />
      </div>
    </header>
  );
}
