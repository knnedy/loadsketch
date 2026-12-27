"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { secondary } from "@/components/buttons";
import { CanvasLoading } from "@/components/canvas-loading";
import { ErrorPage } from "@/components/error-page";
import { readDraft } from "@/lib/draft";
import { useMoveDesign } from "../hooks/use-move-design";

const failure = new Error("The design could not be moved to the account.");

// Someone who designed without an account and then signed in carries on in the
// project their design became.
export function MoveDesign({ example }: { example?: string }) {
  const router = useRouter();
  const move = useMoveDesign("/design");
  const [failed, setFailed] = useState(false);

  // Leaves the page when it worked. False means it didn't.
  const start = useCallback(async () => {
    const found = readDraft();
    if (found?.kind !== "draft" || found.draft.nodes.length === 0) {
      const wanted = example ? `?example=${encodeURIComponent(example)}#examples` : "";
      router.replace(`/projects${wanted}`);
      return true;
    }
    const id = await move(found.draft);
    if (id) router.replace(`/projects/${id}`);
    return id !== null;
  }, [router, move, example]);

  useEffect(() => {
    void start().then((ok) => setFailed(!ok));
  }, [start]);

  if (!failed) return <CanvasLoading doing="Moving your design to your account" />;
  return (
    <ErrorPage
      error={failure}
      retry={() => {
        setFailed(false);
        void start().then((ok) => setFailed(!ok));
      }}
      title="Your design didn’t move"
      other={
        <Link href="/projects" className={`${secondary} h-11! px-5! text-sm!`}>
          All projects
        </Link>
      }>
      It is still safe in this browser. Try again in a moment.
    </ErrorPage>
  );
}
