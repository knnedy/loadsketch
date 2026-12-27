"use client";

import { usePathname, useRouter } from "next/navigation";
import { Menu } from "@base-ui/react/menu";
import { LayoutGrid, LogOut } from "lucide-react";
import { Divider, Item, popup } from "@/components/menu";
import { ThemeChoices } from "@/components/theme-button";
import { authClient } from "@/lib/auth-client";

export interface AppUser {
  name: string;
  email: string;
}

// `named` is for the home page: it writes the name beside the initial, and
// leaves out the theme, which has its own button there.
export function UserMenu({ user, named }: { user: AppUser; named?: boolean }) {
  const router = useRouter();
  const inProjects = usePathname().startsWith("/projects");
  const name = user.name || user.email;

  async function signOut() {
    await authClient.signOut();
    // Everywhere else can still be seen without an account.
    if (inProjects) router.push("/");
    router.refresh();
  }

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={named ? `${name}, account menu` : "Account menu"}
        className={`press flex shrink-0 items-center gap-2 rounded-full text-[13px] font-medium ${
          named ? "h-9 border bg-(--raised) px-1 hover:bg-(--hover) sm:pr-3.5" : "hover:brightness-95 dark:hover:brightness-110"
        }`}>
        <span className={`grid place-items-center rounded-full bg-(--track) text-xs ${named ? "size-6.5" : "size-8"}`}>
          {name.charAt(0).toUpperCase()}
        </span>
        {named && <span className="max-w-40 truncate max-sm:hidden">{name}</span>}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={6} className="z-50 outline-none">
          <Menu.Popup className={`${popup} max-w-72`}>
            <div className="px-2.5 py-1.5">
              <p className="text-xs text-muted-foreground">Signed in as</p>
              <p className="truncate font-medium">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </div>
            <Divider />
            {!inProjects && (
              <Item icon={<LayoutGrid />} onSelect={() => router.push("/projects")}>Your projects</Item>
            )}
            {!named && (
              <>
                {!inProjects && <Divider />}
                <ThemeChoices />
                <Divider />
              </>
            )}
            <Item icon={<LogOut />} onSelect={signOut}>Sign out</Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
