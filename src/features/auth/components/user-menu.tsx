"use client";

import { useRouter } from "next/navigation";
import { Menu } from "@base-ui/react/menu";
import { LogOut } from "lucide-react";
import { useTheme } from "next-themes";
import { Choices, Divider, Item, popup } from "@/components/menu";
import { authClient } from "@/lib/auth-client";

export interface AppUser {
  name: string;
  email: string;
}

const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Same as this device" },
] as const;

export function UserMenu({ user }: { user: AppUser }) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  async function signOut() {
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Account menu"
        className="press grid size-8 place-items-center rounded-full bg-(--track) text-xs font-medium hover:brightness-95 dark:hover:brightness-110">
        {(user.name || user.email).charAt(0).toUpperCase()}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={6} className="z-50 outline-none">
          <Menu.Popup className={`${popup} max-w-72`}>
            <div className="px-2.5 py-1.5">
              <p className="truncate font-medium">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </div>
            <Divider />
            <Choices
              label="Colours"
              value={(theme ?? "system") as (typeof THEMES)[number]["value"]}
              options={THEMES}
              onChange={setTheme}
            />
            <Divider />
            <Item icon={<LogOut />} onSelect={signOut}>Sign out</Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
