type SettingStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const PREFIX = "faultscape:";
// The app's former name. Settings saved under it move over on first read.
const LEGACY_PREFIX = "loadscape:";

// Both functions throw when storage is blocked, so callers choose a fallback.
export function readSetting(
  name: string,
  storage: SettingStorage = window.localStorage,
): string | null {
  const current = storage.getItem(PREFIX + name);
  if (current !== null) return current;

  const legacy = storage.getItem(LEGACY_PREFIX + name);
  if (legacy === null) return null;
  try {
    storage.setItem(PREFIX + name, legacy);
    storage.removeItem(LEGACY_PREFIX + name);
  } catch {
    // Storage is full: keep using the old copy.
  }
  return legacy;
}

export function writeSetting(
  name: string,
  value: string,
  storage: SettingStorage = window.localStorage,
) {
  storage.setItem(PREFIX + name, value);
}
