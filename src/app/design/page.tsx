import type { Metadata } from "next";
import { findUser } from "@/server/session";
import { MoveDesign } from "@/features/projects/components/move-design";
import { GuestWorkspace } from "@/features/workspace/components/guest-workspace";

export const metadata: Metadata = {
  title: "Design a system",
  description:
    "Start from a finished design or an empty canvas. Add databases, caches and queues, link them, run traffic through them, and take the picture with you.",
  // Examples open here too, and are not pages of their own.
  alternates: { canonical: "/design" },
};

const one = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

export default async function DesignPage({ searchParams }: PageProps<"/design">) {
  const query = await searchParams;
  const example = one(query.example);
  const fresh = one(query.new);
  // With an account, the design in this browser becomes a project.
  if (await findUser()) return <MoveDesign example={example} />;
  return (
    <GuestWorkspace
      key={`${example}|${fresh}`}
      example={example}
      blank={fresh !== undefined}
    />
  );
}
