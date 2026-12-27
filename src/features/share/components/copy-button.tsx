"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CircleAlert, CopyPlus } from "lucide-react";
import { primary, quiet, secondary } from "@/components/buttons";
import { Picture, Window } from "@/components/window";
import { useTopologyStore, useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { useRunApi } from "@/features/run/run-provider";
import { settingsOf } from "@/features/run/store/run-store";
import { keepCopy, readDraft, type Draft } from "@/lib/draft";
import { prepareSave } from "@/lib/topology/io";
import { buildProjectPreview, type ProjectPreview } from "@/lib/topology/preview";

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
  const [taken, setTaken] = useState<{ key: string; name: string | null; preview: ProjectPreview | null } | null>(null);
  const keepIt = useRef<HTMLButtonElement>(null);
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
      const there = readDraft();
      setTaken({
        ...result,
        preview: there?.kind === "draft" ? buildProjectPreview(there.draft.nodes, there.draft.edges, { named: true }) : null,
      });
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
        className={`${quiet} shrink-0 disabled:opacity-40`}>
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
      {asking && taken && (
        <Window
          title={taken.name ? `Replace “${taken.name}”?` : "Replace the design in this browser?"}
          first={keepIt}
          onClose={() => setAsking(false)}>
          {taken.preview && <Picture preview={taken.preview} className="h-48 border-b" />}
          <div className="p-5">
            <p className="leading-5 text-pretty">
              {taken.name
                ? "This browser keeps one design at a time, so the copy would erase the one above. With an account you can keep both."
                : "It is damaged and can’t be read, and the copy would erase it. Open it first if you want to keep it as a file."}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button ref={keepIt} type="button" onClick={() => setAsking(false)} className={`${primary} flex-1`}>Keep it</button>
              {taken.name ? (
                <Link href={`/sign-up?redirect=${here}`} className={`${secondary} flex-1 whitespace-nowrap`}>Create an account</Link>
              ) : (
                <Link href="/design" className={`${secondary} flex-1`}>Open it</Link>
              )}
              <button type="button" onClick={() => copy(taken.key)} className={`${secondary} flex-1 text-(--hot)`}>
                Replace it
              </button>
            </div>
          </div>
        </Window>
      )}
    </>
  );
}
