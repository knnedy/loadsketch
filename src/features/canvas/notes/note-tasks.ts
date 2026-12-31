const TASK = /^(\s*[-*+] \[)([ xX])(\])/gm;

// Ticks or clears one box of a note, counting from the top.
export function toggleTask(markdown: string, index: number) {
  let seen = -1;
  return markdown.replace(TASK, (line, start: string, mark: string, end: string) => {
    seen += 1;
    return seen === index ? `${start}${mark === " " ? "x" : " "}${end}` : line;
  });
}

// The first line without its Markdown signs, to name a note from far away.
export function titleOf(markdown: string) {
  const line = markdown.split("\n").find((text) => text.trim()) ?? "";
  return line
    .replace(/^\s*(#{1,6}|[-*+]|\d+\.)\s+(\[[ xX]\]\s+)?/, "")
    .replace(/[*_`]/g, "")
    .trim();
}
