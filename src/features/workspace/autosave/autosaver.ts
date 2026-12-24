export type SaveStatus =
  | "saved"
  | "dirty"
  | "saving"
  | "error"
  | "signed-out"
  | "blocked"
  | "conflict";

export type SaveOutcome =
  | { kind: "ok" }
  | { kind: "unauthorized" }
  | { kind: "rejected" }
  | { kind: "network" }
  | { kind: "conflict" }
  | { kind: "blocked"; message: string };

const DEBOUNCE_MS = 1000;
const RETRY_MS = 5000;

const STATUS_AFTER = {
  unauthorized: "signed-out",
  rejected: "error",
  network: "error",
  blocked: "blocked",
  conflict: "conflict",
} as const;

// Saves one at a time, a moment after the last edit. Only a network failure
// retries by itself: the others would fail again until something changes.
export function createAutosaver({
  save,
  onStatus,
}: {
  save: () => Promise<SaveOutcome>;
  onStatus: (status: SaveStatus, message: string | null) => void;
}) {
  let status: SaveStatus = "saved";
  let dirty = false;
  let inFlight = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function update(next: SaveStatus, message: string | null = null) {
    status = next;
    onStatus(next, message);
  }

  function clearTimer() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function saveIn(delay: number) {
    clearTimer();
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, delay);
  }

  // Edits that land mid-save set `dirty` again, and the loop saves once more
  // with the latest state.
  async function flush() {
    if (inFlight || !dirty || status === "conflict") return;
    inFlight = true;
    clearTimer();
    try {
      while (dirty) {
        dirty = false;
        update("saving");
        const outcome = await save().catch(
          (): SaveOutcome => ({ kind: "network" }),
        );
        if (outcome.kind === "ok") continue;
        dirty = true;
        update(
          STATUS_AFTER[outcome.kind],
          outcome.kind === "blocked" ? outcome.message : null,
        );
        if (outcome.kind === "network") saveIn(RETRY_MS);
        return;
      }
      update("saved");
    } finally {
      inFlight = false;
    }
  }

  return {
    edited() {
      dirty = true;
      // A conflict waits for the user, so saving again would only repeat it.
      if (status === "conflict") return;
      if (status !== "saving") update("dirty");
      saveIn(DEBOUNCE_MS);
    },
    flush,
    // Coming back to the tab may mean the user signed in again.
    focused() {
      if (status === "error" || status === "signed-out") void flush();
    },
    // The user chose to keep this copy after a conflict.
    resume() {
      if (status !== "conflict") return;
      update("dirty");
      void flush();
    },
    // The store now holds exactly what the server has.
    markSaved() {
      dirty = false;
      clearTimer();
      update("saved");
    },
    hasUnsavedWork: () => dirty || inFlight,
    // Leaving the page: whatever is pending is saved once, with no retry.
    dispose() {
      clearTimer();
      void flush().then(clearTimer);
    },
  };
}
