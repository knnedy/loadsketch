"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CircleAlert, CopyPlus } from "lucide-react";
import { primary, secondary } from "@/components/buttons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTopologyStore, useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { useRunApi } from "@/features/run/run-provider";
import { settingsOf } from "@/features/run/store/run-store";
import { keepCopy, type Draft } from "@/lib/draft";
import { prepareSave } from "@/lib/topology/io";

export type SaveCopy = (
  design: Pick<Draft, "id" | "name" | "nodes" | "edges" | "run">,
) => Promise<{ ok: true; projectId: string } | { ok: false; error: "unauthorized" | "invalid" }>;

type Problem = { text: string; signIn?: boolean };

const FAILED = "The copy wasn’t made. Check your connection and try again.";
const NO_ROOM =
  "This browser has no room for the copy, or doesn’t allow sites to keep anything. With an account it is kept there instead.";

// The copy is what is on screen, with the visitor's own traffic and outages.
export function CopyButton({ name, saveCopy }: { name: string; saveCopy?: SaveCopy }) {
  const router = useRouter();
  const here = encodeURIComponent(usePathname());
  const topology = useTopologyStoreApi();
  const run = useRunApi();
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  const [busy, startCopy] = useTransition();
  const [problem, setProblem] = useState<Problem | null>(null);
  // The design in this browser that the copy would replace.
  const [taken, setTaken] = useState<{ key: string; name: string | null } | null>(null);
  const [asking, setAsking] = useState(false);

  const copy = (replacing: string | null) =>
    startCopy(async () => {
      setProblem(null);
      setAsking(false);
      const { nodes, edges } = topology.getState();
      const prepared = prepareSave(nodes, edges);
      if (!prepared.ok) return setProblem({ text: prepared.message });
      const work = { ...prepared.topology, run: settingsOf(run.getState()) };

      if (saveCopy) {
        const result = await saveCopy({ ...work, id: crypto.randomUUID(), name }).catch(() => null);
        if (result?.ok) return router.push(`/projects/${result.projectId}`);
        return setProblem(
          result?.error === "unauthorized"
            ? { text: "You were signed out. Sign in, then make your copy.", signIn: true }
            : { text: FAILED },
        );
      }
      const result = keepCopy(name, work, replacing);
      if (result.ok) return router.push("/design");
      if (result.error === "storage") return setProblem({ text: NO_ROOM, signIn: true });
      setTaken(result);
      setAsking(true);
    });

  return (
    <>
      <button
        type="button"
        aria-label="Make a copy"
        aria-busy={busy}
        disabled={empty || busy}
        title="Make your own copy to change. This one stays as it is"
        onClick={() => copy(null)}
        className={`${secondary} shrink-0 disabled:opacity-40`}>
        <CopyPlus />
        <span className="max-sm:hidden">{busy ? "Copying…" : "Make a copy"}</span>
      </button>
      {problem && (
        <p role="alert" className="panel absolute top-full right-3 z-50 mt-1 flex max-w-80 gap-2 p-3 text-[13px]">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-(--hot)" />
          <span>{problem.text}</span>
          {problem.signIn ? (
            <Link href={`/sign-in?redirect=${here}`} className="press shrink-0 self-start font-medium text-primary">
              Sign in
            </Link>
          ) : (
            <button type="button" onClick={() => setProblem(null)} className="press self-start font-medium text-primary">
              OK
            </button>
          )}
        </p>
      )}
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{taken?.name ? `Replace “${taken.name}”?` : "Replace the design in this browser?"}</DialogTitle>
            <DialogDescription>
              {taken?.name
                ? "This browser keeps one design at a time, so the copy would erase it. With an account you can keep both."
                : "It is damaged and can’t be read, and the copy would erase it. Open it first if you want to keep it as a file."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setAsking(false)} className={primary}>Keep it</button>
            {taken?.name ? (
              <Link href={`/sign-up?redirect=${here}`} className={secondary}>Create an account</Link>
            ) : (
              <Link href="/design" className={secondary}>Open it</Link>
            )}
            <button type="button" onClick={() => copy(taken?.key ?? null)} className={`${secondary} text-(--hot)`}>
              Replace it
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
