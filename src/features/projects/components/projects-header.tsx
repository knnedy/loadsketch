import type { ReactNode } from "react";
import { Brand } from "@/components/brand";
import { ThemeButton } from "@/components/theme-button";
import { UserMenu, type AppUser } from "@/features/auth/components/user-menu";

export function ProjectsHeader({
  user,
  children,
}: {
  user: AppUser;
  children?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 shrink-0 border-b bg-background">
      {/* As wide as the page below, so the logo stands over its left edge. */}
      <div className="mx-auto flex h-14 w-full max-w-304 items-center justify-between px-5 sm:px-8">
        <Brand />
        <div className="flex items-center gap-2">
          {children}
          <ThemeButton />
          <UserMenu user={user} />
        </div>
      </div>
    </header>
  );
}
