import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutosaver, type SaveOutcome } from "./autosaver";

const OK: SaveOutcome = { kind: "ok" };

function setup(...outcomes: (SaveOutcome | Error)[]) {
  const save = vi.fn(async () => {
    const next = outcomes.shift() ?? OK;
    if (next instanceof Error) throw next;
    return next;
  });
  const statuses: string[] = [];
  const messages: (string | null)[] = [];
  const autosaver = createAutosaver({
    save,
    onStatus: (status, message) => {
      statuses.push(status);
      messages.push(message);
    },
  });
  return { autosaver, save, statuses, messages };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("autosaver", () => {
  it("saves once, a second after the last edit", async () => {
    const { autosaver, save, statuses } = setup();
    autosaver.edited();
    await vi.advanceTimersByTimeAsync(900);
    autosaver.edited();
    await vi.advanceTimersByTimeAsync(900);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)).toBe("saved");
    expect(autosaver.hasUnsavedWork()).toBe(false);
  });

  it("saves again when an edit lands during a save", async () => {
    let finish = () => {};
    const save = vi
      .fn<() => Promise<SaveOutcome>>()
      .mockImplementationOnce(
        () => new Promise((resolve) => (finish = () => resolve(OK))),
      )
      .mockResolvedValue(OK);
    const autosaver = createAutosaver({ save, onStatus: () => {} });
    autosaver.edited();
    await vi.advanceTimersByTimeAsync(1000);
    autosaver.edited();
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("retries a network failure by itself", async () => {
    const { autosaver, save, statuses } = setup(new Error("offline"));
    autosaver.edited();
    await vi.advanceTimersByTimeAsync(1000);
    expect(statuses.at(-1)).toBe("error");
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(statuses.at(-1)).toBe("saved");
  });

  it("stops on a blocked save, says why, and tries again after an edit", async () => {
    const { autosaver, save, statuses, messages } = setup({
      kind: "blocked",
      message: "Too large",
    });
    autosaver.edited();
    await vi.advanceTimersByTimeAsync(60_000);
    autosaver.focused();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)).toBe("blocked");
    expect(messages.at(-1)).toBe("Too large");
    expect(autosaver.hasUnsavedWork()).toBe(true);

    autosaver.edited();
    await vi.advanceTimersByTimeAsync(1000);
    expect(statuses.at(-1)).toBe("saved");
  });

  it("tries again on focus after the user was signed out", async () => {
    const { autosaver, save } = setup({ kind: "unauthorized" });
    autosaver.edited();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(save).toHaveBeenCalledTimes(1);
    autosaver.focused();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("waits for the user after a conflict, even through edits and focus", async () => {
    const { autosaver, save, statuses } = setup({ kind: "conflict" });
    autosaver.edited();
    await vi.advanceTimersByTimeAsync(1000);
    autosaver.edited();
    autosaver.focused();
    void autosaver.flush();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)).toBe("conflict");
    expect(autosaver.hasUnsavedWork()).toBe(true);
  });

  it("saves this copy when the user keeps it after a conflict", async () => {
    const { autosaver, save, statuses } = setup({ kind: "conflict" });
    autosaver.edited();
    await vi.advanceTimersByTimeAsync(1000);
    autosaver.resume();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(statuses.at(-1)).toBe("saved");
  });

  it("saves nothing after the newer copy was loaded", async () => {
    const { autosaver, save } = setup({ kind: "conflict" });
    autosaver.edited();
    await vi.advanceTimersByTimeAsync(1000);
    autosaver.edited();
    autosaver.markSaved();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(autosaver.hasUnsavedWork()).toBe(false);
  });

  it("saves pending work once when disposed, without retrying", async () => {
    const { autosaver, save } = setup(new Error("offline"));
    autosaver.edited();
    autosaver.dispose();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
