"use client";

import { Menu } from "@base-ui/react/menu";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Choices, popup } from "./menu";

const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Same as this device" },
] as const;

// For inside a menu.
export function ThemeChoices() {
  const { theme, setTheme } = useTheme();
  return (
    <Choices
      label="Theme"
      value={(theme ?? "system") as (typeof THEMES)[number]["value"]}
      options={THEMES}
      onChange={setTheme}
    />
  );
}

// For pages without an account menu to put the choices in.
export function ThemeButton() {
  const { themes } = useTheme();
  // The page for when the layout itself fails has no themes to choose from.
  if (!themes.length) return null;
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Theme"
        className="press grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground data-popup-open:bg-(--hover)">
        <Sun className="size-4.5 dark:hidden" />
        <Moon className="size-4.5 not-dark:hidden" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={6} className="z-50 outline-none">
          <Menu.Popup className={popup}>
            <ThemeChoices />
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
