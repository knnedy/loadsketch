"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Copy, Flag } from "lucide-react";
import { primary, secondary, TextArea, Toggle } from "@/components/controls";
import { Problem, Window } from "@/components/window";
import { useTopologyStore, useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { packDesign } from "@/lib/design-link";
import { MOST_WORDS, reportAddress } from "@/lib/report";
import { prepareSave } from "@/lib/topology/io";
import { useRunApi } from "../run-provider";
import { settingsOf } from "../store/run-store";
import { useAnswer } from "./answer";

// Below how the numbers are worked out, where someone who doubts one ends up.
export function ReportRow() {
  const openPanel = useTopologyStore((s) => s.openPanel);
  return (
    <button
      type="button"
      onClick={() => openPanel("report")}
      className="flex h-11 w-full items-center gap-2 border-t px-4 text-left text-sm font-semibold hover:bg-(--hover) focus-visible:-outline-offset-2!">
      <Flag aria-hidden className="size-4 text-muted-foreground" />
      This looks wrong
    </button>
  );
}

// The design in a link, like the one for sharing without an account. Its name
// stays out of it.
function useDesignLink() {
  const topology = useTopologyStoreApi();
  const run = useRunApi();
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const { nodes, edges } = topology.getState();
    const prepared = prepareSave(nodes, edges);
    const packed = prepared.ok
      ? packDesign({ ...prepared.topology, name: "Reported design", run: settingsOf(run.getState()) })
      : Promise.reject(new Error(prepared.message));
    packed.then(
      (text) => setLink(`${location.origin}/share#${text}`),
      (problem: Error) => setError(problem.message),
    );
  }, [run, topology]);
  return { link, error };
}

function ReportWindow({ onClose }: { onClose: () => void }) {
  const first = useRef<HTMLTextAreaElement>(null);
  const { title, why } = useAnswer();
  const { link, error } = useDesignLink();
  const [words, setWords] = useState("");
  const [attached, setAttached] = useState(false);
  const [copy, setCopy] = useState<"done" | "failed" | null>(null);
  const design = attached && link ? { link, results: `${title}. ${why}` } : undefined;
  const { address, tooLarge } = reportAddress({ words, design });
  const ready = words.trim() !== "" && (!attached || !!link);
  const go = `${primary} mt-5 h-10! w-full`;
  return (
    <Window title="This looks wrong" first={first} onClose={onClose}>
      <div className="min-h-0 overflow-y-auto p-5 [scrollbar-width:none]">
        <TextArea
          ref={first}
          label="What looks wrong, and what did you expect?"
          rows={4}
          placeholder="For example: the database is 50% busy, but I expected it to be full."
          maxLength={MOST_WORDS}
          value={words}
          onChange={(event) => setWords(event.target.value)}
        />
        <div className="mt-4 rounded-lg border p-3">
          <Toggle
            label="Attach this design"
            hint="Then the same run can be repeated. Its names and notes become public too."
            on={attached}
            onChange={setAttached}
          />
          {attached && error && <div className="mt-3"><Problem>{error}</Problem></div>}
          {tooLarge && (
            <div className="mt-3 border-t pt-3">
              <p className="leading-5 text-pretty">This design is too large to go along by itself. Copy its link and paste it on GitHub.</p>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(link!).then(() => setCopy("done"), () => setCopy("failed"))}
                className={`${secondary} mt-2.5`}>
                {copy === "done" ? <Check /> : <Copy />}
                <span aria-live="polite">{copy === "done" ? "Link copied" : "Copy link"}</span>
              </button>
              {copy === "failed" && <div className="mt-2.5"><Problem>The browser didn’t allow copying. Export the design and add the file instead.</Problem></div>}
            </div>
          )}
        </div>
        {ready ? (
          <a href={address} target="_blank" rel="noreferrer" onClick={onClose} className={go}>
            Continue on GitHub
            <ArrowUpRight aria-hidden />
          </a>
        ) : (
          <button type="button" disabled className={`${go} disabled:opacity-60`}>
            Continue on GitHub
            <ArrowUpRight aria-hidden />
          </button>
        )}
        <p className="mt-3 text-xs leading-4.5 text-pretty text-muted-foreground">
          Nothing is sent yet. On GitHub you can read it through and then send it. You need an account
          there, and everyone can read what you send.
        </p>
      </div>
    </Window>
  );
}

export function ReportDialog() {
  const open = useTopologyStore((s) => s.activePanel === "report");
  const closePanel = useTopologyStore((s) => s.closePanel);
  return open ? <ReportWindow onClose={closePanel} /> : null;
}
