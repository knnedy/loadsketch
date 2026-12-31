"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore, useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { nextTry, progressOf, type NextTry } from "@/lib/catalog/tries";
import { STEADY } from "@/lib/simulation/load-profile";
import { isEarly } from "../store/run-store";
import { useDesigns } from "../use-designs";
import { useClimb, useRun, useRunApi } from "../run-provider";

// How long it stays ticked before the next one.
const TICKED_MS = 2600;

const keyOf = ({ note, index }: NextTry) => `${note} ${index}`;

// One thing to try in a design that began as a template. It is done by its
// button or by hand, and once it was seen the next one takes its place.
export function Suggestion() {
  const running = useTopologyStore((s) => s.running);
  const all = useTopologyStore((s) => s.nodes);
  const aside = useTopologyStore((s) => s.aside);
  const nodes = useMemo(() => (aside.size ? all.filter(({ id }) => !aside.has(id)) : all), [all, aside]);
  const setTried = useTopologyStore((s) => s.setTried);
  const topology = useTopologyStoreApi();
  const { edit } = useDiagram();
  const { climb } = useClimb();
  const { test } = useDesigns();
  const run = useRunApi();
  // Undoing a change brings back an older note, but not what was seen.
  const [past, setPast] = useState<ReadonlySet<string>>(new Set());
  const next = useMemo(() => nextTry(nodes, past), [nodes, past]);
  const load = useRun((s) => s.load);
  const outages = useRun((s) => s.outages);
  const second = useRun((s) => s.second);
  const both = useRun((s) => s.design === "all");
  const ready = useRun((s) => !s.pending && !s.moment && !isEarly(s) && s.run.summary !== null);
  const progress = next && progressOf(next, nodes, { load, outages, second, both });
  const key = next && keyOf(next);
  const [ticked, setTicked] = useState<string | null>(null);
  if (running && ready && progress === "seen" && ticked !== key) setTicked(key);
  const done = ticked === key && key !== null;

  const finish = () => {
    if (!next || !key) return;
    setPast(new Set([...past, key]));
    const tried = [...next.tried, next.index];
    const after = nextTry(nodes, new Set([...past, key]));
    setTried(next.note, after?.note === next.note ? tried : null);
  };
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(finish, TICKED_MS);
    return () => clearTimeout(timer);
    // Counted from when it was ticked, whatever changes meanwhile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, key]);

  if (!running || !next || climb) return null;
  const { item, down, set, note } = next;
  const doing = !done && progress !== "waiting";
  const start = () => {
    if (item.both) test("all");
    run.getState().tryOut(item.load ?? STEADY, down);
    if (set.size) edit(`try ${key}`, () => topology.getState().updateNodeConfigs(set));
  };
  return (
    <section key={key} aria-label="Something to try" className="suggestion">
      <div className="flex min-h-0 items-center gap-x-3 gap-y-1.5 overflow-hidden max-sm:flex-wrap max-sm:pl-3 border-b bg-(--hover) py-1.5 pr-2 pl-4">
        {done && (
          <span className="-mr-1 grid size-5 shrink-0 place-items-center rounded-full bg-(--ok-tint) text-(--ok)">
            <Check aria-hidden className="size-3.5" strokeWidth={3} />
          </span>
        )}
        <p role="status" className="min-w-0 flex-1 leading-4.5 max-sm:pl-1 font-medium text-pretty">
          {done && <span className="sr-only">Done: </span>}
          {item.asks}
        </p>
        {!done && (
          <button
            type="button"
            disabled={doing}
            onClick={start}
            className="press h-8 shrink-0 rounded-lg bg-primary/12 max-sm:order-last max-sm:mr-1 max-sm:h-10 max-sm:w-full px-3 font-semibold whitespace-nowrap text-primary hover:bg-primary/20 disabled:pointer-events-none disabled:opacity-60">
            {item.does}
          </button>
        )}
        <button
          type="button"
          aria-label="Don’t suggest anything for this design"
          title="Don’t suggest anything for this design"
          onClick={() => {
            setPast(new Set([...past, note]));
            setTried(note, null);
          }}
          className="press -ml-1.5 grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          <X aria-hidden className="size-4" />
        </button>
      </div>
    </section>
  );
}
