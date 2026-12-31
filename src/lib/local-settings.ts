export type SettingStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const PREFIX = "surgescape:";
// The app's former names, newest first. What was saved under them moves over
// on first read, designs included.
const FORMER_PREFIXES = ["loadsketch:", "faultscape:", "loadscape:"];

// These all throw when storage is blocked, so callers choose a fallback.
export function readSetting(
  name: string,
  storage: SettingStorage = window.localStorage,
): string | null {
  const current = storage.getItem(PREFIX + name);
  if (current !== null) return current;

  for (const former of FORMER_PREFIXES) {
    const saved = storage.getItem(former + name);
    if (saved === null) continue;
    try {
      storage.setItem(PREFIX + name, saved);
      storage.removeItem(former + name);
    } catch {
      // Storage is full: keep using the old copy.
    }
    return saved;
  }
  return null;
}

export function writeSetting(
  name: string,
  value: string,
  storage: SettingStorage = window.localStorage,
) {
  storage.setItem(PREFIX + name, value);
}

export function removeSetting(
  name: string,
  storage: SettingStorage = window.localStorage,
) {
  // An old copy left behind would come back on the next read.
  for (const prefix of [PREFIX, ...FORMER_PREFIXES]) storage.removeItem(prefix + name);
}
