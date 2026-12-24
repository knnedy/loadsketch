"use client";

import type { ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import { Check } from "lucide-react";
import { formatKey } from "@/lib/shortcuts";

export const popup =
  "panel pop min-w-56 p-1.5 text-[13px] outline-none origin-(--transform-origin)";
const row =
  "flex h-8 cursor-default items-center gap-2.5 rounded-lg px-2.5 outline-none data-highlighted:bg-(--hover) data-disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0";

const isMac = () => /Mac|iPhone|iPad/.test(navigator.userAgent);

// A shortcut as this computer writes it.
export const keyText = (...keys: string[]) =>
  keys.map((key) => formatKey(key, isMac())).join(isMac() ? "" : " ");

export function Keys({ keys, className = "" }: { keys: string[]; className?: string }) {
  return (
    <kbd className={`font-sans text-xs text-muted-foreground ${className}`}>
      {keyText(...keys)}
    </kbd>
  );
}

// These also work inside a Base UI context menu, which shares its parts.
export function Item({
  icon,
  keys,
  danger,
  disabled,
  onSelect,
  children,
}: {
  icon?: ReactNode;
  keys?: string[];
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <Menu.Item
      disabled={disabled}
      onClick={onSelect}
      className={`${row} ${danger ? "text-(--hot)" : ""}`}>
      {icon && (
        <span className={danger ? "" : "text-muted-foreground"}>{icon}</span>
      )}
      <span className="flex-1">{children}</span>
      {keys && <Keys keys={keys} />}
    </Menu.Item>
  );
}

export function CheckItem({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <Menu.CheckboxItem checked={checked} onCheckedChange={onChange} className={row}>
      <span className="size-4 shrink-0">
        <Menu.CheckboxItemIndicator>
          <Check className="text-primary" />
        </Menu.CheckboxItemIndicator>
      </span>
      {children}
    </Menu.CheckboxItem>
  );
}

export const Divider = () => <Menu.Separator className="my-1.5 h-px bg-border" />;
