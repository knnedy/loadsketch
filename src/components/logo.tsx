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

export function Logo({ icon, size }: { icon: string; size: number }) {
  const loaded = useSyncExternalStore(subscribe, () => ready, () => false);
  if (!loaded) return <span style={{ width: size, height: size }} />;
  return <Icon icon={icon} width={size} height={size} />;
}
