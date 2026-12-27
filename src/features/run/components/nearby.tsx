"use client";

import { useState } from "react";
import { clock } from "@/lib/simulation/recording";
import { useRun } from "../run-provider";
import { useGoTo } from "../use-run-actions";
import { Place } from "./place";

const SHOWN = 4;

// What else failed or came close, and what isn't connected.
export function useNearby() {
  const { notes } = useRun((s) => s.findings);
  const { issues } = useRun((s) => s.readiness);
  const loose = issues.filter((issue) => issue.nodeId && issue.severity === "warning");
  return { notes, loose, count: notes.length + loose.length };
}

export function Nearby() {
  const { notes, loose, count } = useNearby();
  const names = useRun((s) => s.names);
  const goTo = useGoTo();
  const [all, setAll] = useState(false);
  if (!count) return null;
  const rows = [
    ...notes.map((note) => (
      <Place
        key={`${note.target.id} ${note.text}`}
        id={note.target.id}
        name={note.name}
        detail={note.text}
        tone={note.tone}
        value={<span className="text-[13px] text-muted-foreground">{clock(note.second)}</span>}
        onOpen={() => goTo(note.target, note.second)}
      />
    )),
    ...loose.map((issue) => (
      <Place
        key={issue.id}
        id={issue.nodeId}
        name={names.get(issue.nodeId!) ?? "Not connected"}
        detail={issue.message}
        tone="warm"
        onOpen={() => goTo({ kind: "node", id: issue.nodeId! })}
      />
    )),
  ];
  const more = rows.length - SHOWN;
  return (
    <section className="border-t px-4 pt-3 pb-2">
      <h3 className="font-medium">Also worth a look</h3>
      <ul className="-mx-2 mt-1">
        {(all || more === 1 ? rows : rows.slice(0, SHOWN)).map((row) => (
          <li key={row.key}>{row}</li>
        ))}
      </ul>
      {more > 1 && (
        <button type="button" onClick={() => setAll(!all)} className="press mb-1 font-medium text-primary">
          {all ? "Show fewer" : `Show ${more} more`}
        </button>
      )}
    </section>
  );
}
