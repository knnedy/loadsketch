"use client";

import { useRef } from "react";
import Link from "next/link";
import { primary, secondary } from "@/components/buttons";
import { Picture, Window } from "@/components/window";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useDesignPicture } from "./use-design-picture";

const REASONS = {
  share: ["Share", "A link has to work on other computers, so it needs an account."],
  history: ["Version history", "Earlier versions are kept in an account, so it needs one."],
  "save-template": ["Save as a template", "Your templates are kept in an account, so it needs one."],
} as const;

function Reason({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  const picture = useDesignPicture();
  const first = useRef<HTMLAnchorElement>(null);
  return (
    <Window title={title} first={first} onClose={onClose}>
      {picture && <Picture preview={picture} className="h-48 border-b" />}
      <div className="p-5">
        <p className="text-sm leading-5 font-medium text-pretty">{text}</p>
        <p className="mt-1 leading-5 text-muted-foreground">
          {picture ? "This design comes with you." : "It is free, and what you design comes with you."}
        </p>
        <div className="mt-5 flex gap-2">
          <Link ref={first} href="/sign-up?redirect=%2Fdesign" className={`${primary} flex-1`}>Create an account</Link>
          <Link href="/sign-in?redirect=%2Fdesign" className={`${secondary} flex-1`}>Sign in</Link>
        </div>
      </div>
    </Window>
  );
}

// What the windows that need an account show to someone without one.
export function NeedsAccount() {
  const panel = useTopologyStore((s) => s.activePanel);
  const closePanel = useTopologyStore((s) => s.closePanel);
  if (!panel || !(panel in REASONS)) return null;
  const [title, text] = REASONS[panel as keyof typeof REASONS];
  return <Reason key={panel} title={title} text={text} onClose={closePanel} />;
}
