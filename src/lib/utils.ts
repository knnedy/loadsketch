import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Our own text sizes, which it would take for colours.
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["tiny", "name", "title", "display", "hero"] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export const MAX_USER_NAME_LENGTH = 80;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PROJECT_NAME_LENGTH = 80;

export function normalizeProjectName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length === 0 || name.length > MAX_PROJECT_NAME_LENGTH) return null;
  return name;
}

const relativeTimeFormat = new Intl.RelativeTimeFormat("en", {
  numeric: "auto",
});

export function formatRelativeTime(date: Date, now: Date = new Date()): string {
  const elapsed = Math.round((now.getTime() - date.getTime()) / 1000);
  if (elapsed < 45) return "just now";
  if (elapsed < 3_600) {
    return relativeTimeFormat.format(
      -Math.max(1, Math.floor(elapsed / 60)),
      "minute",
    );
  }
  if (elapsed < 86_400) {
    return relativeTimeFormat.format(-Math.floor(elapsed / 3_600), "hour");
  }
  if (elapsed < 7 * 86_400) {
    return relativeTimeFormat.format(-Math.floor(elapsed / 86_400), "day");
  }
  return date.toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

export const MAX_TEMPLATE_NAME_LENGTH = 60;
export const MAX_TEMPLATE_DESCRIPTION_LENGTH = 140;

export function normalizeTemplateName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length === 0 || name.length > MAX_TEMPLATE_NAME_LENGTH) return null;
  return name;
}

// The description is optional: an empty string is valid, null means invalid.
export function normalizeTemplateDescription(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim().replace(/\s+/g, " ");
  return text.length > MAX_TEMPLATE_DESCRIPTION_LENGTH ? null : text;
}

export const MAX_SNAPSHOT_NAME_LENGTH = 60;

export function normalizeSnapshotName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length === 0 || name.length > MAX_SNAPSHOT_NAME_LENGTH) return null;
  return name;
}
