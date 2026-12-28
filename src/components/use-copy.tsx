"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { primary, secondary } from "@/components/buttons";
import { Picture, Window } from "@/components/window";
import { keepCopy, readDraft, type Draft, type Work } from "@/lib/draft";
import { prepareSave } from "@/lib/topology/io";
import { buildProjectPreview, type ProjectPreview } from "@/lib/topology/preview";

export type SaveCopy = (
  design: Pick<Draft, "id" | "name" | "nodes" | "edges" | "run">,
) => Promise<{ ok: true; projectId: string } | { ok: false; error: "unauthorized" | "invalid" }>;

type Problem = { text: string; signIn?: boolean };

const FAILED = "The copy wasn’t made. Check your connection and try again.";
const NO_ROOM =
  "This browser has no room for the copy, or doesn’t allow sites to keep anything. With an account it is kept there instead.";

interface Copying {
  copy: (name: string, work: Work & { untouched?: boolean }) => void;
  busy: boolean;
  // What went wrong, or the question before a design is replaced.
  says: ReactNode;
}

// Opens a copy of a design in the canvas: as a project with an account, which is
// when there is a `saveCopy`, or else as the one design in this browser.
export function useCopy(saveCopy: SaveCopy | undefined, alertClass: string): Copying {
  const router = useRouter();
  const here = encodeURIComponent(usePathname());
  const [busy, startCopy] = useTransition();
  const [problem, setProblem] = useState<Problem | null>(null);
  // The design in this browser that the copy would replace.
  const [taken, setTaken] = useState<{ replace: () => void; name: string | null; preview: ProjectPreview | null } | null>(null);
  const keepIt = useRef<HTMLButtonElement>(null);
  const [asking, setAsking] = useState(false);

  const make = (name: string, from: Work & { untouched?: boolean }, replacing: string | null) =>
    startCopy(async () => {
      setProblem(null);
      setAsking(false);
      const prepared = prepareSave(from.nodes, from.edges);
      if (!prepared.ok) return setProblem({ text: prepared.message });
      const work = { ...prepared.topology, run: from.run };

      if (saveCopy) {
        const result = await saveCopy({ ...work, id: crypto.randomUUID(), name }).catch(() => null);
        if (result?.ok) return router.push(`/projects/${result.projectId}`);
        return setProblem(
          result?.error === "unauthorized"
            ? { text: "You were signed out. Sign in, then make your copy.", signIn: true }
            : { text: FAILED },
        );
      }
      const result = keepCopy(name, { ...work, untouched: from.untouched }, replacing);
      if (result.ok) return router.push("/design");
      if (result.error === "storage") return setProblem({ text: NO_ROOM, signIn: true });
      const there = readDraft();
      setTaken({
        name: result.name,
        replace: () => make(name, from, result.key),
        preview: there?.kind === "draft" ? buildProjectPreview(there.draft.nodes, there.draft.edges, { named: true }) : null,
      });
      setAsking(true);
    });

  const says = (
    <>
      {problem && (
        <p role="alert" className={`panel absolute z-50 flex max-w-80 gap-2 p-3 text-sm ${alertClass}`}>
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
                ? "This browser keeps one design at a time, so opening another erases the one above. With an account you can keep both."
                : "It is damaged and can’t be read, and opening another erases it. Open it first if you want to keep it as a file."}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button ref={keepIt} type="button" onClick={() => setAsking(false)} className={`${primary} flex-1 whitespace-nowrap`}>Keep it</button>
              {taken.name ? (
                <Link href={`/sign-up?redirect=${here}`} className={`${secondary} flex-1 whitespace-nowrap`}>Create an account</Link>
              ) : (
                <Link href="/design" className={`${secondary} flex-1`}>Open it</Link>
              )}
              <button type="button" onClick={taken.replace} className={`${secondary} flex-1 whitespace-nowrap text-(--hot)`}>
                Replace it
              </button>
            </div>
          </div>
        </Window>
      )}
    </>
  );
  return { copy: (name, work) => make(name, work, null), busy, says };
}
