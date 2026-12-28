"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Slider } from "@/components/slider";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { perSecond } from "@/lib/simulation/recording";
import { amountAt, topOf } from "@/lib/simulation/traffic";
import { useRun } from "../run-provider";
import { isEarly, type RunState } from "../store/run-store";
import { useTraffic } from "../use-run-actions";

const LIMIT = 1_000_000_000;
// The handle never waits for the design, which follows this often.
const FOLLOW_MS = 120;
const KEYS: Record<string, number> = {
  ArrowRight: 0.02,
  ArrowUp: 0.02,
  ArrowLeft: -0.02,
  ArrowDown: -0.02,
  PageUp: 0.1,
  PageDown: -0.1,
};

// Kept back while the headline still says that all is fine so far.
const mostOf = (s: RunState) => (isEarly(s) ? null : (s.most?.total ?? null));
const failingOf = (s: RunState) => (isEarly(s) ? 0 : (1 - s.findings.answered) * 100);

// Moves at once, and tells the design about it a few times a second.
function useDraft(total: number, send: (total: number) => void) {
  const [draft, setDraft] = useState<number | null>(null);
  const next = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(send);
  useEffect(() => {
    latest.current = send;
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  const flush = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (next.current !== null) latest.current(next.current);
    next.current = null;
  };
  return {
    move: (value: number) => {
      setDraft(value);
      next.current = value;
      timer.current ??= setTimeout(flush, FOLLOW_MS);
    },
    settle: () => {
      flush();
      setDraft(null);
    },
    shown: draft ?? total,
  };
}

function useAmount() {
  const { total, senders, hold, setTotal } = useTraffic();
  const setAdjusting = useRun((s) => s.setAdjusting);
  const most = useRun(mostOf);
  const { move, settle, shown } = useDraft(total, (next) => setTotal(next, true));
  // The scale stays as it is until something is typed past its end.
  const [{ home, times }, setHome] = useState({ home: total, times: 5 });
  const top = topOf(home, most, times);
  if (total > top) setHome({ home: total, times: 1.5 });
  const holding = useRef(false);
  // The browser reports the last place once more after letting go.
  const left = useRef<number | null>(null);
  const set = (next: number) => {
    if (next === total) return;
    hold();
    setTotal(next);
  };
  return {
    senders,
    most,
    top,
    shown,
    over: most !== null && shown > most,
    set,
    step: (by: number) =>
      set(amountAt(Math.min(top, Math.max(0, total + by * top)), top, [])),
    slide: (place: number) => {
      const value = amountAt(place, top, most === null ? [home] : [home, most]);
      if (holding.current) return move(value);
      const again = value === left.current;
      left.current = null;
      if (!again) set(value);
    },
    grab: () => {
      hold();
      holding.current = true;
      setAdjusting(true);
    },
    drop: () => {
      if (!holding.current) return;
      holding.current = false;
      left.current = shown;
      settle();
      setAdjusting(false);
    },
  };
}

type AmountState = ReturnType<typeof useAmount>;

// From nothing to a few times as much. Past the most it can take, it is red.
function Scale({ amount, className }: { amount: AmountState; className: string }) {
  const { senders, most, top, shown, over } = amount;
  const says = useId();
  const edge = most === null ? 1 : most / top;
  return (
    <div
      className={`amount ${className}`}
      title={most === null ? "How much is sent" : `How much is sent. More than ${perSecond(most)} is too much for this design`}
      data-over={over || undefined}
      style={{ "--at": shown / top, "--most": edge } as CSSProperties}
      onPointerDown={amount.grab}
      onPointerUp={amount.drop}
      onPointerCancel={amount.drop}
      onBlur={amount.drop}
      onKeyDown={(event) => {
        const by = KEYS[event.key];
        if (!by) return;
        event.preventDefault();
        amount.step(by);
      }}>
      <div className="relative flex">
        <span aria-hidden className="amount-track" />
        <Slider
          label={senders > 1 ? `Requests sent by ${senders} together` : "Requests sent"}
          valueText={perSecond(shown)}
          describedBy={says}
          min={0}
          max={top}
          step={top / 1000}
          value={shown}
          onChange={amount.slide}
          className="relative w-full"
        />
      </div>
      <div aria-hidden className="amount-scale">
        {edge > 0.15 && <span className="left-1.5">0</span>}
        {most !== null && <span className="amount-edge">{formatRateCompact(most)}</span>}
        {(most === null || edge < 0.75) && <span className="right-0">{formatRateCompact(top)}</span>}
      </div>
      <span id={says} className="sr-only">
        {most !== null && `It can take ${perSecond(most)}.`}
      </span>
    </div>
  );
}

function Typed({ total, onDone }: { total: number; onDone: (total: number | null) => void }) {
  const cancelled = useRef(false);
  return (
    <input
      autoFocus
      inputMode="decimal"
      aria-label="Requests sent a second"
      defaultValue={total}
      onFocus={(event) => event.target.select()}
      onBlur={(event) => {
        const text = event.target.value.replaceAll(",", "").trim();
        const next = Number(text);
        const valid = text && Number.isFinite(next) && !cancelled.current;
        onDone(valid ? Math.min(LIMIT, Math.max(0, next)) : null);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") cancelled.current = true;
        if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
      }}
      className="h-10 w-18 shrink-0 rounded-lg border border-primary bg-(--well) text-center font-semibold outline-none!"
    />
  );
}

// The amount with what comes of it, like the figure on a card. It can be typed.
function Exact({ amount }: { amount: AmountState }) {
  const { shown, over } = amount;
  const failing = useRun(failingOf);
  const [typing, setTyping] = useState(false);
  if (typing) {
    return (
      <Typed
        total={shown}
        onDone={(next) => {
          setTyping(false);
          if (next !== null) amount.set(next);
        }}
      />
    );
  }
  return (
    <button
      type="button"
      title="Click to type it"
      aria-label={`Type how much is sent, now ${perSecond(shown)}`}
      onClick={() => setTyping(true)}
      className="press h-10 w-18 shrink-0 rounded-lg text-center hover:bg-(--hover)">
      <span className={`block leading-4.5 font-semibold ${over ? "text-(--hot)" : ""}`}>{perSecond(shown)}</span>
      {failing >= 0.05 ? (
        <span className="block text-tiny leading-3.5 font-medium text-(--hot)">
          {failing < 10 ? failing.toFixed(1) : Math.round(failing)}% fail
        </span>
      ) : (
        <span className="block text-tiny leading-3.5 text-muted-foreground">sent</span>
      )}
    </button>
  );
}

// How much everyone sends together.
export function Amount() {
  const amount = useAmount();
  if (!amount.senders) return null;
  return (
    <div className="flex shrink-0 items-center gap-1.5 max-md:hidden">
      <Scale amount={amount} className="w-44 max-xl:w-30" />
      <Exact amount={amount} />
    </div>
  );
}

// The same on a small screen, where the run bar has no room for it.
export function AmountField() {
  const amount = useAmount();
  if (!amount.senders) return null;
  return (
    <div className="md:hidden">
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium">
          {amount.senders > 1 ? `Requests sent by ${amount.senders} together` : "Requests sent"}
        </span>
        <Exact amount={amount} />
      </div>
      <Scale amount={amount} className="w-full" />
    </div>
  );
}
