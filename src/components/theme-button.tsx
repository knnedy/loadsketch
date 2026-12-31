"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Item } from "./menu";

// Follows the device until someone switches. Switching to what the device has
// anyway follows it again.
function useSwitch() {
  const { themes, resolvedTheme, systemTheme, setTheme } = useTheme();
  const next = resolvedTheme === "dark" ? "light" : "dark";
  return {
    next,
    // The page for when the layout itself fails has no themes to choose from.
    ready: themes.length > 0,
    change: () => setTheme(next === systemTheme ? "system" : next),
  };
}

export function ThemeButton({ className = "" }: { className?: string }) {
  const { ready, change } = useSwitch();
  if (!ready) return null;
  return (
    <button
      type="button"
      aria-label="Switch between light and dark"
      title="Light or dark"
      onClick={change}
      className={`press grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground ${className}`}>
      <Sun className="size-4.5 dark:hidden" />
      <Moon className="size-4.5 not-dark:hidden" />
    </button>
  );
}

// For a menu on a small screen, where the bar has no room for the button.
export function ThemeItem() {
  const { next, change } = useSwitch();
  return (
    <Item icon={next === "dark" ? <Moon /> : <Sun />} onSelect={change}>
      {next === "dark" ? "Dark mode" : "Light mode"}
    </Item>
  );
}
