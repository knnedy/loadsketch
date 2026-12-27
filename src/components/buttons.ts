// Plain strings in a file of their own, so server components can use them too.
export const button =
  "press flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-[13px] font-medium [&_svg]:size-4";
export const primary = `${button} bg-primary text-primary-foreground hover:opacity-90`;
// For a row of tools, where a border each would make them compete.
export const quiet = `${button} hover:bg-(--hover) [&_svg]:text-muted-foreground`;
export const secondary = `${button} border bg-(--raised) hover:bg-(--hover)`;
