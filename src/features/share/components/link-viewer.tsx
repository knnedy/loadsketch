"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { primary } from "@/components/buttons";
import { CanvasLoading } from "@/components/canvas-loading";
import { MessagePage } from "@/components/message-page";
import type { SaveCopy } from "@/components/use-copy";
import { unpackDesign, type LinkedDesign } from "@/lib/design-link";
import { ShareViewer } from "./share-viewer";

// Signing in leaves the page, and the design may not go along in an address
// that a server reads. So this tab remembers it.
const KEPT = "loadsketch:link";

function kept() {
  try {
    return sessionStorage.getItem(KEPT) ?? "";
  } catch {
    return "";
  }
}

function keep(packed: string) {
  try {
    sessionStorage.setItem(KEPT, packed);
  } catch {
    // Only coming back after signing in needs it.
  }
}

function subscribe(onChange: () => void) {
  addEventListener("hashchange", onChange);
  return () => removeEventListener("hashchange", onChange);
}
const inLink = () => location.hash.slice(1) || kept();

export function LinkViewer({ account, saveCopy }: { account?: ReactNode; saveCopy?: SaveCopy }) {
  const packed = useSyncExternalStore(subscribe, inLink, () => null);
  const [opened, setOpened] = useState<{ packed: string; design: LinkedDesign | null } | null>(null);

  useEffect(() => {
    if (packed === null) return;
    let gone = false;
    void unpackDesign(packed).then((design) => {
      if (gone) return;
      setOpened({ packed, design });
      if (design) keep(packed);
    });
    return () => {
      gone = true;
    };
  }, [packed]);

  if (!opened || opened.packed !== packed) return <CanvasLoading words="wide" />;
  const { design } = opened;
  if (!design) {
    return (
      <MessagePage
        number="404"
        title="This link doesn’t work"
        action={
          <Link href="/" className={`${primary} h-11! px-5! text-sm!`}>
            See what Loadsketch is
          </Link>
        }>
        Part of it is missing. The whole design is in the link, so it is long, and some apps cut it off. Ask for it again, or
        copy all of it.
      </MessagePage>
    );
  }
  return (
    <ShareViewer
      key={packed}
      projectName={design.name}
      initialRun={design.run}
      initialTopology={design}
      account={account}
      saveCopy={saveCopy}
    />
  );
}
