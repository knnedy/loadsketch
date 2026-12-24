"use client";

import { ArrowRight } from "lucide-react";
import { Tile } from "@/components/tile";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { Note } from "@/lib/simulation/findings";
import { isPart, lookOf } from "@/lib/topology/kinds";
import { clock } from "@/lib/simulation/recording";
import { useRun } from "../run-provider";
import { useGoTo } from "../use-run-actions";

function Row({ note }: { note: Note }) {
  const goTo = useGoTo();
  const node = useTopologyStore((s) => s.nodes.find((n) => n.id === note.target.id));
  const look = node && isPart(node) ? lookOf(node.data) : null;
  return (
    <li>
      <button
        type="button"
        title={`${note.name}: ${note.text}`}
        onClick={() => goTo(note.target, note.second)}
        className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-left hover:bg-(--hover)">
        {look ? (
          <Tile icon={look.icon} kind={look.kind} size={24} />
        ) : (
          <span className="grid size-6 shrink-0 place-items-center rounded-[28%] bg-(--track) text-muted-foreground">
            <ArrowRight aria-hidden className="size-3.5" />
          </span>
        )}
        <span className="max-w-[55%] shrink-0 truncate font-medium">{note.name}</span>
        <span className={`min-w-0 flex-1 truncate text-xs ${note.tone === "hot" ? "text-(--hot)" : "text-(--warm)"}`}>
          {note.text}
        </span>
        <span className="text-xs text-muted-foreground">{clock(note.second)}</span>
      </button>
    </li>
  );
}

// What else failed or came close, and what isn't connected.
export function Nearby() {
  const { notes } = useRun((s) => s.findings);
  const readiness = useRun((s) => s.readiness);
  const summary = useRun((s) => s.run.summary);
  const goTo = useGoTo();
  const loose = readiness.issues.filter(
    (issue) => issue.nodeId && (issue.severity === "warning" || !summary),
  );
  return (
    <>
      <h3 className="mb-1.5 text-[13px] font-semibold">
        {notes.length || !loose.length ? "Also worth a look" : "Not connected"}
      </h3>
      {!notes.length && !loose.length && (
        <p className="text-muted-foreground">Nothing else came close to its limit.</p>
      )}
      <ul className="-mx-2">
        {notes.slice(0, 8).map((note) => (
          <Row key={`${note.target.id}${note.text}`} note={note} />
        ))}
        {loose.map((issue) => (
          <li key={issue.id}>
            <button
              type="button"
              onClick={() => goTo({ kind: "node", id: issue.nodeId! })}
              className="w-full rounded-lg px-2 py-1.5 text-left leading-4.5 text-muted-foreground hover:bg-(--hover)">
              {issue.message}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
