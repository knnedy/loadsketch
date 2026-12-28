"use client";

import { useMemo, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Check, LoaderCircle, Minus, Move, Pencil, Plus, Trash2 } from "lucide-react";
import { primary, secondary } from "@/components/buttons";
import { RelativeTime } from "@/components/relative-time";
import { Scroll } from "@/components/scroll";
import { Picture, Problem, Window } from "@/components/window";
import { useDiagram } from "@/features/diagram/diagram-actions";
import {
  useTopologyStore,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import { compareDesigns, type Difference } from "@/lib/topology/compare";
import { prepareSave } from "@/lib/topology/io";
import { buildProjectPreview, formatPreviewCounts } from "@/lib/topology/preview";
import type { AppEdge, AppNode } from "@/lib/topology/types";
import { MAX_SNAPSHOT_NAME_LENGTH } from "@/lib/utils";
import {
  createSnapshot,
  deleteSnapshot,
  getSnapshot,
  type SnapshotActionError,
  type SnapshotSummary,
} from "../actions/snapshot-actions";

type Design = { nodes: AppNode[]; edges: AppEdge[] };

const OFFLINE = "Couldn't reach the server. Check your connection and try again.";
const PROBLEMS: Record<SnapshotActionError, string> = {
  unauthorized: "You were signed out. Sign in again in another tab, then try again.",
  not_found: "That version no longer exists.",
  limit: "You have 30 versions of this project, which is the most there can be. Delete one first.",
  invalid: `Use a name of up to ${MAX_SNAPSHOT_NAME_LENGTH} characters.`,
};

const NAMED = 4;
const some = (names: string[]) =>
  names.length > NAMED + 1
    ? `${names.slice(0, NAMED).join(", ")} and ${names.length - NAMED} more`
    : names.join(", ").replace(/, ([^,]*)$/, " and $1");
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const also = (names: string[], links: number) =>
  [...(names.length ? [some(names)] : []), ...(links ? [count(links, "connection")] : [])].join(", and ");

function Change({ icon, label, children }: { icon: ReactNode; label: string; children?: ReactNode }) {
  return (
    <li className="flex gap-2.5 leading-5 [&_svg]:mt-0.75 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
      {icon}
      <span className="min-w-0">
        <span className="text-muted-foreground">{label}</span> {children}
      </span>
    </li>
  );
}

// What pressing the button would do to the design on the canvas.
function Changes({ difference }: { difference: Difference }) {
  const { added, removed, changed, notes, linksAdded, linksRemoved, linksChanged } = difference;
  if (difference.same) return <p className="leading-5">This is the same as what you have now.</p>;
  return (
    <>
      <h3 className="mb-1.5 font-semibold">Going back to it</h3>
      <ul className="space-y-0.5">
        {(added.length > 0 || linksAdded > 0) && (
          <Change icon={<Plus />} label="Brings back">{also(added, linksAdded)}</Change>
        )}
        {(removed.length > 0 || linksRemoved > 0) && (
          <Change icon={<Minus />} label="Takes away">{also(removed, linksRemoved)}</Change>
        )}
        {(changed.length > 0 || linksChanged > 0) && (
          <Change icon={<Pencil />} label="Changes back">{also(changed, linksChanged)}</Change>
        )}
        {notes > 0 && <Change icon={<Pencil />} label="Changes">{count(notes, "note")}</Change>}
        {difference.onlyMoved && <Change icon={<Move />} label="Only moves things to where they were" />}
      </ul>
    </>
  );
}

function Row({
  name,
  detail,
  chosen,
  onChoose,
}: {
  name: string;
  detail: ReactNode;
  chosen: boolean;
  onChoose: () => void;
}) {
  return (
    <label className="relative flex cursor-pointer items-center gap-3 rounded-lg border border-transparent px-3 py-2 hover:bg-(--hover) has-checked:border-primary has-checked:bg-primary/6 has-focus-visible:outline-2 has-focus-visible:outline-ring">
      <input type="radio" name="version" checked={chosen} onChange={onChoose} className="sr-only" />
      <span className="min-w-0">
        <span className="block truncate text-sm leading-5 font-medium">{name}</span>
        <span className="block truncate text-xs leading-4.5 text-muted-foreground">{detail}</span>
      </span>
    </label>
  );
}

function History({
  projectId,
  versions,
  onClose,
}: {
  projectId: string;
  versions: SnapshotSummary[];
  onClose: () => void;
}) {
  const store = useTopologyStoreApi();
  const { replace } = useDiagram();
  // The same form as a stored one, so the two can be compared.
  const [now] = useState(() => {
    const { nodes, edges } = store.getState();
    return prepareSave(nodes, edges);
  });
  const [opened, setOpened] = useState<Record<string, Design>>({});
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [kept, setKept] = useState<string | null>(null);
  const [erasing, setErasing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // One deleted in another tab is no longer in the list.
  const chosen = versions.find(({ id }) => id === chosenId);
  const design = chosen ? opened[chosen.id] : now.ok ? now.topology : undefined;
  const preview = useMemo(
    () => design && buildProjectPreview(design.nodes, design.edges, { named: true }),
    [design],
  );
  const difference = useMemo(
    () => (chosen && design && now.ok ? compareDesigns(now.topology, design) : null),
    [chosen, design, now],
  );

  const names = new Set(versions.map((version) => version.name));
  let number = versions.length + 1;
  while (names.has(`Version ${number}`)) number += 1;

  const attempt = (work: () => Promise<{ ok: true } | { ok: false; error: SnapshotActionError }>, then: () => void) =>
    startTransition(async () => {
      const result = await work().catch(() => null);
      if (result?.ok) return then();
      setError(result ? PROBLEMS[result.error] : OFFLINE);
    });

  async function open(id: string) {
    const result = await getSnapshot(id).catch(() => null);
    if (result?.ok) {
      const { nodes, edges } = result;
      setOpened((all) => ({ ...all, [id]: { nodes, edges } }));
    } else setError(result ? PROBLEMS[result.error] : OFFLINE);
  }
  function choose(id: string | null) {
    setChosenId(id);
    setErasing(false);
    setError(null);
    setKept(null);
    if (id && !opened[id]) void open(id);
  }
  function keep(event: FormEvent) {
    event.preventDefault();
    if (!now.ok) return;
    setError(null);
    const called = name.trim() || `Version ${number}`;
    attempt(
      () => createSnapshot(projectId, called, now.topology),
      () => {
        setName("");
        setKept(called);
      },
    );
  }
  function erase(id: string) {
    setError(null);
    attempt(() => deleteSnapshot(id), () => choose(null));
  }
  function goBack() {
    if (!design) return;
    replace(design.nodes, design.edges);
    onClose();
  }

  const empty = now.ok && now.topology.nodes.length === 0;
  const problem = error ?? (!chosen && !now.ok ? now.message : null);
  return (
    <Window title="Version history" size="wide" onClose={onClose}>
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <div className="flex min-w-0 flex-col max-md:shrink-0 md:flex-1 md:border-r">
          <div className="relative flex min-h-0 flex-1 flex-col">
            {design || !chosen ? (
              <Picture named preview={preview ?? null} className="h-44 md:h-auto md:flex-1" />
            ) : (
              <div role="status" className="flex h-44 items-center justify-center gap-2 bg-(--canvas) text-muted-foreground md:h-auto md:flex-1">
                {!error && (
                  <>
                    <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
                    Opening it
                  </>
                )}
              </div>
            )}
          </div>
          <div className="border-y px-5 py-4 md:min-h-32 md:border-b-0">
            {difference ? (
              <Changes difference={difference} />
            ) : chosen ? null : (
              <>
                <h3 className="font-semibold">What you have now</h3>
                <p className="mt-1 leading-5 text-pretty text-muted-foreground">
                  {versions.length > 0
                    ? "Choose an earlier version to see it here, and what going back to it would change."
                    : "Keep it as it is before you try something bigger. You can come back to it at any time."}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-col max-md:flex-1 md:w-80">
          <Scroll className="min-h-24 flex-1">
            <div role="radiogroup" aria-label="Versions" className="space-y-1 p-3">
              <Row
                name="Now"
                detail={now.ok ? formatPreviewCounts(buildProjectPreview(now.topology.nodes, now.topology.edges)) : "On the canvas"}
                chosen={!chosen}
                onChoose={() => choose(null)}
              />
              {versions.map((version) => (
                <Row
                  key={version.id}
                  name={version.name}
                  detail={<>Kept <RelativeTime date={version.createdAt} /></>}
                  chosen={version.id === chosenId}
                  onChoose={() => choose(version.id)}
                />
              ))}
              {versions.length === 0 && (
                <p className="px-3 py-2 leading-5 text-muted-foreground">No earlier versions yet.</p>
              )}
            </div>
          </Scroll>

          <div className="shrink-0 space-y-3 border-t p-5">
            {problem && <Problem>{problem}</Problem>}
            {!chosen ? (
              <form onSubmit={keep} className="space-y-2">
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={MAX_SNAPSHOT_NAME_LENGTH}
                  placeholder={`Version ${number}`}
                  aria-label="Name of this version"
                  className="h-10 w-full rounded-lg border border-(--field) bg-(--well) px-3 text-base transition-colors hover:border-muted-foreground focus-visible:-outline-offset-1! sm:text-sm"
                />
                <button type="submit" disabled={pending || empty || !now.ok} className={`${primary} h-10! w-full disabled:opacity-60`}>
                  {pending ? "Keeping it…" : "Keep this version"}
                </button>
                {kept && (
                  <p role="status" className="flex items-center gap-2 pt-1 leading-4.5">
                    <Check className="size-4 shrink-0 text-(--ok)" />
                    <span className="truncate">Kept as “{kept}”</span>
                  </p>
                )}
              </form>
            ) : erasing ? (
              <div role="group" aria-label="Delete this version">
                <p className="leading-5 text-pretty">
                  Delete “{chosen.name}”? This can’t be undone. What is on the canvas stays.
                </p>
                <div className="mt-3 flex gap-2">
                  <button autoFocus type="button" onClick={() => setErasing(false)} className={`${secondary} flex-1`}>Keep it</button>
                  <button type="button" disabled={pending} onClick={() => erase(chosen.id)} className={`${secondary} flex-1 text-(--hot) disabled:opacity-60`}>
                    Delete it
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex gap-2">
                  <button type="button" disabled={!design || difference?.same} onClick={goBack} className={`${primary} h-10! flex-1 disabled:opacity-60`}>
                    Go back to this
                    <ArrowRight />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${chosen.name}`}
                    title="Delete this version"
                    onClick={() => setErasing(true)}
                    className={`${secondary} size-10! px-0! text-muted-foreground hover:text-(--hot)`}>
                    <Trash2 />
                  </button>
                </div>
                <p className="text-xs leading-4.5 text-pretty text-muted-foreground">
                  Undo brings back what you have now.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </Window>
  );
}

export function HistoryDialog({ projectId, versions }: { projectId: string; versions: SnapshotSummary[] }) {
  const open = useTopologyStore((s) => s.activePanel === "history");
  const closePanel = useTopologyStore((s) => s.closePanel);
  return open ? <History projectId={projectId} versions={versions} onClose={closePanel} /> : null;
}
