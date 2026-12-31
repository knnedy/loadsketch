// "mod" is ⌘ on a Mac and Ctrl elsewhere.
export const shortcuts: [string, [string, string[]][]][] = [
  ["Build", [
    ["Add a component", ["mod", "K"]],
    ["Group what is selected", ["mod", "G"]],
    ["Copy", ["mod", "C"]],
    ["Cut", ["mod", "X"]],
    ["Paste, also in another project", ["mod", "V"]],
    ["Duplicate", ["mod", "D"]],
    ["Pull out a copy", ["Alt", "Drag"]],
    ["Remove", ["Delete"]],
    ["Undo", ["mod", "Z"]],
    ["Redo", ["mod", "Shift", "Z"]],
  ]],
  ["Run", [
    ["Run, or go back to designing", ["mod", "Enter"]],
    ["Play or pause", ["Space"]],
    ["Back or forward a second", ["←", "→"]],
  ]],
  ["Look around", [
    ["Find in the diagram", ["/"]],
    ["Zoom in", ["+"]],
    ["Zoom out", ["−"]],
    ["Show everything", ["Shift", "1"]],
    ["Show what is selected", ["Shift", "2"]],
    ["Only the canvas", ["mod", "\\"]],
    ["This window", ["?"]],
  ]],
  ["Select", [
    ["Everything", ["mod", "A"]],
    ["With a box", ["Shift", "Drag"]],
    ["Nothing", ["Esc"]],
  ]],
];

export function formatKey(key: string, isMac: boolean) {
  if (key === "mod") return isMac ? "⌘" : "Ctrl";
  if (key === "Alt") return isMac ? "⌥" : "Alt";
  if (key === "Shift") return isMac ? "⇧" : "Shift";
  return key;
}
