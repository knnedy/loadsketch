"use client";

import { useSyncExternalStore } from "react";
import { addCollection, Icon, type IconifyJSON } from "@iconify/react/offline";

let ready = false;
const waiting = new Set<() => void>();

// The logos are a file of their own, so they never hold up the page.
function subscribe(tell: () => void) {
  if (!waiting.size && !ready) {
    void import("@/lib/catalog/logos.json").then(({ default: sets }) => {
      (sets as unknown as IconifyJSON[]).forEach((set) => addCollection(set));
      ready = true;
      waiting.forEach((each) => each());
    });
  }
  waiting.add(tell);
  return () => waiting.delete(tell);
}

const useLogos = () =>
  useSyncExternalStore(subscribe, () => ready, () => false);

// For inside another drawing, placed by its middle.
export function LogoAt({ icon, x, y, size }: { icon: string; x: number; y: number; size: number }) {
  if (!useLogos()) return null;
  return <Icon icon={icon} x={x - size / 2} y={y - size / 2} width={size} height={size} />;
}

export function Logo({ icon, size }: { icon: string; size: number }) {
  if (!useLogos()) return <span style={{ width: size, height: size }} />;
  return <Icon icon={icon} width={size} height={size} />;
}
