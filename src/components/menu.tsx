"use client";

import type { ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import { Check, ChevronRight } from "lucide-react";
import { formatKey } from "@/lib/shortcuts";

export const popup =
  "panel pop min-w-56 p-1.5 text-sm outline-none origin-(--transform-origin)";
export const row =
  "flex h-8 cursor-default items-center gap-2.5 rounded-lg px-2.5 outline-none data-highlighted:bg-(--hover) data-disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0";

export const isMac = () => /Mac|iPhone|iPad/.test(navigator.userAgent);

// A shortcut as this computer writes it.
export const keyText = (...keys: string[]) =>
  keys.map((key) => formatKey(key, isMac())).join(isMac() ? "" : " ");

export function Keys({ keys, className = "" }: { keys: string[]; className?: string }) {
  return (
    <kbd className={`font-sans text-xs text-muted-foreground pointer-coarse:hidden ${className}`}>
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

// Opens a second menu beside it.
export function Submenu({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <Menu.SubmenuRoot>
      <Menu.SubmenuTrigger className={`${row} data-popup-open:bg-(--hover)`}>
        <span className="text-muted-foreground">{icon}</span>
        <span className="flex-1">{label}</span>
        <ChevronRight className="text-muted-foreground" />
      </Menu.SubmenuTrigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={4} alignOffset={-6} collisionPadding={8} className="z-50 outline-none">
          <Menu.Popup className={popup}>{children}</Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.SubmenuRoot>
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

// One of a few, like a theme or an order.
export function Choices<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
}) {
  return (
    <Menu.RadioGroup value={value} onValueChange={onChange} aria-label={label}>
      <p aria-hidden className="px-2.5 pt-1.5 pb-1 text-xs text-muted-foreground">
        {label}
      </p>
      {options.map((option) => (
        <Menu.RadioItem key={option.value} value={option.value} closeOnClick className={row}>
          <span className="size-4 shrink-0">
            <Menu.RadioItemIndicator>
              <Check className="text-primary" />
            </Menu.RadioItemIndicator>
          </span>
          {option.label}
        </Menu.RadioItem>
      ))}
    </Menu.RadioGroup>
  );
}

export const Divider = () => <Menu.Separator className="my-1.5 h-px bg-border" />;
