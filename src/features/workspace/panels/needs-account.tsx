"use client";

import Link from "next/link";
import { primary, secondary } from "@/components/buttons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";

const REASONS = {
  share: ["Share this diagram", "A link has to work on other computers, so it needs an account."],
  history: ["Version history", "Earlier versions are kept in an account, so it needs one."],
  "save-template": ["Save as template", "Your templates are kept in an account, so it needs one."],
} as const;

// What the panels that need an account show to someone without one.
export function NeedsAccount() {
  const panel = useTopologyStore((s) => s.activePanel);
  const closePanel = useTopologyStore((s) => s.closePanel);
  const reason = panel && panel in REASONS ? REASONS[panel as keyof typeof REASONS] : null;
  if (!reason) return null;
  return (
    <Dialog open onOpenChange={(open) => !open && closePanel()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{reason[0]}</DialogTitle>
          <DialogDescription>{reason[1]} This design comes with you.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Link href="/sign-up?redirect=%2Fdesign" className={primary}>Create an account</Link>
          <Link href="/sign-in?redirect=%2Fdesign" className={secondary}>Sign in</Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
