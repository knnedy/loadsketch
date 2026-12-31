"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { primary, secondary } from "@/components/buttons";
import { Brand } from "@/components/brand";
import { CanvasLoading } from "@/components/canvas-loading";
import { dots, Drawing } from "@/components/diagram-preview";
import { ThemeButton } from "@/components/theme-button";
import { exampleWithNote } from "@/lib/catalog/example";
import { downloadText } from "@/lib/download";
import {
  discardDraft,
  hasWork,
  newDraft,
  readDraft,
  startDraft,
  type Draft,
} from "@/lib/draft";
import { sanitizeRunSettings } from "@/lib/simulation/run-settings";
import { startWith } from "@/lib/topology/designs";
import { buildProjectPreview } from "@/lib/topology/preview";
import { WorkspaceShell } from "./workspace-shell";

const EMPTY = { nodes: [], edges: [], run: sanitizeRunSettings(null) };

type Shown =
  | { kind: "open"; draft: Draft; started: boolean }
  | { kind: "ask"; draft: Draft }
  | { kind: "unreadable"; text: string };

function start(example: string | undefined, replacing: Draft | null): Shown {
  const found = example ? exampleWithNote(example) : null;
  const draft = found
    ? newDraft(found.name, {
        ...found.topology,
        run: { ...EMPTY.run, ...startWith(found.topology.nodes, found.topology.edges) },
      }, replacing)
    : newDraft("Untitled project", EMPTY, replacing);
  return { kind: "open", draft, started: true };
}

function look(wanted: Wanted): Shown {
  const found = readDraft();
  if (found?.kind === "unreadable") return found;
  const draft = found?.draft ?? null;
  const starts = wanted.blank || wanted.example;
  if (starts && hasWork(draft)) return { kind: "ask", draft };
  if (starts || !draft) return start(wanted.example, draft);
  return { kind: "open", draft, started: false };
}

function Frame({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className={`flex min-h-dvh flex-1 flex-col ${dots}`}>
      <header className="flex h-16 shrink-0 items-center justify-between px-5 sm:px-8">
        <Brand />
        <ThemeButton />
      </header>
      <main className="mx-auto flex w-full max-w-160 flex-1 flex-col justify-center px-5 pb-20 sm:px-8">
        <h1 className="text-display font-semibold tracking-tighter text-balance">{title}</h1>
        <p className="mt-3 text-base leading-6 text-pretty text-muted-foreground">{text}</p>
        {children}
      </main>
    </div>
  );
}

const big = "h-11! px-5! text-sm!";

function Ask({ draft, name, onKeep, onReplace }: {
  draft: Draft;
  name: string;
  onKeep: () => void;
  onReplace: () => void;
}) {
  const preview = buildProjectPreview(draft.nodes, draft.edges, { named: true });
  return (
    <Frame
      title={`Replace “${draft.name}”?`}
      text={`This browser keeps one design at a time. Starting ${name} erases the one below. With an account you can keep both.`}>
      {preview && (
        <div className="mt-8 rounded-2xl border bg-card p-6">
          <Drawing preview={preview} names="under" className="h-40 w-full sm:h-52" />
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" onClick={onKeep} className={`${primary} ${big}`}>Keep working on it</button>
        <Link href="/sign-up?redirect=%2Fdesign" className={`${secondary} ${big}`}>Save it to an account</Link>
        <button type="button" onClick={onReplace} className={`${secondary} ${big} text-(--hot)`}>Replace it</button>
      </div>
    </Frame>
  );
}

interface Wanted {
  example?: string;
  blank?: boolean;
}

function Design({ wanted }: { wanted: Wanted }) {
  const [shown, setShown] = useState(() => look(wanted));
  // Written at once, so a reload finds it, and out of the address, so a reload
  // doesn't start it again.
  useEffect(() => {
    if (shown.kind !== "open") return;
    if (shown.started) startDraft(shown.draft);
    window.history.replaceState(null, "", "/design");
  }, [shown]);

  if (shown.kind === "unreadable") {
    return (
      <Frame
        title="This design can’t be opened"
        text="The copy in this browser is damaged, or from another version of Surgescape. Keep it as a file before you start again.">
        <div className="mt-6 flex flex-wrap gap-2">
          <button type="button" onClick={() => downloadText(shown.text, "surgescape-design.json", "application/json")} className={`${primary} ${big}`}>
            Download it
          </button>
          <button
            type="button"
            onClick={() => {
              discardDraft();
              setShown(start(wanted.example, null));
            }}
            className={`${secondary} ${big}`}>
            Start again
          </button>
        </div>
      </Frame>
    );
  }
  if (shown.kind === "ask") {
    const example = wanted.example && exampleWithNote(wanted.example);
    return (
      <Ask
        draft={shown.draft}
        name={example ? `“${example.name}”` : "a new one"}
        // Read again: another tab may have changed it since.
        onKeep={() => setShown(look({}))}
        onReplace={() => setShown(start(wanted.example, shown.draft))}
      />
    );
  }
  const { draft } = shown;
  return (
    <WorkspaceShell
      key={draft.id}
      projectName={draft.name}
      initialTopology={{ nodes: draft.nodes, edges: draft.edges }}
      initialRun={draft.run}
      initialVersion={draft.version}
    />
  );
}

const never = () => () => {};

// The workspace for someone without an account. Their design is in the browser,
// so nothing can be shown before that is read.
export function GuestWorkspace(wanted: Wanted) {
  const ready = useSyncExternalStore(never, () => true, () => false);
  return ready ? <Design wanted={wanted} /> : <CanvasLoading />;
}
