import type { Metadata } from "next";
import { findUser } from "@/server/session";
import { UserMenu } from "@/features/auth/components/user-menu";
import { importDesign } from "@/features/projects/actions/project-actions";
import { LinkViewer } from "@/features/share/components/link-viewer";

export const metadata: Metadata = {
  title: "Shared design",
  description: "A system designed in Surgescape. Look around, run traffic through it, or make a copy.",
  robots: { index: false, follow: false },
};

// The design is in the link itself, after the "#", so the server never sees it.
export default async function LinkedDesignPage() {
  const user = await findUser();
  return <LinkViewer account={user && <UserMenu user={user} />} saveCopy={user ? importDesign : undefined} />;
}
