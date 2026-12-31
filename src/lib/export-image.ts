import type { Rect } from "@xyflow/react";

const PADDING = 48;
// Browsers refuse a canvas much larger than this.
const MAX_SIDE = 8000;
const XHTML = "http://www.w3.org/1999/xhtml";
const SVG = "http://www.w3.org/2000/svg";
// What text takes from the page around the diagram.
const INHERITED = [
  "font-family",
  "font-size",
  "font-weight",
  "letter-spacing",
  "line-height",
] as const;
// Motion would be caught halfway, and what is on screen has settled.
const STILL = "*,::before,::after{animation:none!important;transition:none!important}";
// Letters keep their distances when the text is drawn larger.
const EXACT = "svg{text-rendering:geometricPrecision}";
// Safari's engine draws soft shadows as hard blocks beside the cards.
const FLAT = "*,::before,::after{box-shadow:none!important}";

export interface ImageLook {
  dark: boolean;
  // Without one, the picture is see-through around the diagram.
  background: boolean;
  notes: boolean;
}

// How large the picture gets, and how much larger than on the canvas that is.
export function imageSize({ width, height }: Pick<Rect, "width" | "height">, wanted: number) {
  const scale = Math.min(wanted, MAX_SIDE / (Math.max(width, height) + PADDING * 2));
  return {
    scale,
    width: Math.round((width + PADDING * 2) * scale),
    height: Math.round((height + PADDING * 2) * scale),
  };
}

async function asDataUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} didn't load`);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// Fonts come as many files, one per alphabet. Only those in use were loaded.
function isLoaded(rule: CSSFontFaceRule) {
  const read = (name: string) => rule.style.getPropertyValue(name).replaceAll('"', "");
  return [...document.fonts].some(
    (font) =>
      font.status === "loaded" &&
      font.family.replaceAll('"', "") === read("font-family") &&
      font.style === (read("font-style") || "normal") &&
      font.unicodeRange === (read("unicode-range") || "U+0-10FFFF"),
  );
}

async function fontText(rule: CSSFontFaceRule, base: string) {
  const urls = [...rule.cssText.matchAll(/url\("?([^")]+)"?\)/g)].map(([, url]) => url);
  let text = rule.cssText;
  for (const url of urls) {
    text = text.replace(url, await asDataUrl(new URL(url, base).href));
  }
  return text;
}

// As it was written: browsers leave out parts of a rule when asked for its
// text, such as a border whose colour is a variable.
async function sourceOf(sheet: CSSStyleSheet) {
  if (sheet.href) return (await fetch(sheet.href)).text();
  return (
    sheet.ownerNode?.textContent ||
    [...sheet.cssRules].map((rule) => rule.cssText).join("\n")
  );
}

// The page's own styles, once. A picture can't load anything, so fonts go in
// it whole.
async function pageStyles() {
  const texts: Promise<string>[] = [];
  const fonts: Promise<string>[] = [];
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      // From another site, like a browser extension.
      continue;
    }
    const base = sheet.href ?? document.baseURI;
    texts.push(sourceOf(sheet));
    for (const rule of rules) {
      if (rule instanceof CSSFontFaceRule && isLoaded(rule)) fonts.push(fontText(rule, base));
    }
  }
  return (await Promise.all([...texts, ...fonts])).join("\n");
}

// The diagram inside copies of what is around it, since styles look at both.
function copyOf(viewport: HTMLElement, transform: string) {
  const copy = viewport.cloneNode(true) as HTMLElement;
  copy.style.transform = transform;
  const boxes = viewport.querySelectorAll<HTMLInputElement>("input[type=checkbox]");
  copy.querySelectorAll("input[type=checkbox]").forEach((box, i) =>
    box.toggleAttribute("checked", boxes[i].checked),
  );
  let whole = copy;
  for (let around = viewport.parentElement; around; around = around.parentElement) {
    if (around === document.documentElement) break;
    const shell = document.createElementNS(XHTML, "div") as HTMLElement;
    shell.className = around.className;
    shell.style.cssText = "all:unset;display:contents";
    // Like the moment of the run being shown.
    for (const name of around.style) {
      if (name.startsWith("--")) shell.style.setProperty(name, around.style.getPropertyValue(name));
    }
    shell.append(whole);
    whole = shell;
  }
  const page = document.createElementNS(XHTML, "div") as HTMLElement;
  const style = getComputedStyle(viewport);
  // By name, because the picture may be in the other theme.
  page.style.color = "var(--foreground)";
  for (const name of INHERITED) page.style.setProperty(name, style.getPropertyValue(name));
  page.append(whole);
  return page;
}

// Captures everything inside `bounds` as a PNG, whatever part of the diagram
// is on screen.
export async function renderCanvasToPng(
  bounds: Rect,
  wanted: number,
  { dark, background, notes }: ImageLook,
): Promise<Blob> {
  const viewport = document.querySelector<HTMLElement>(".react-flow__viewport");
  if (!viewport) throw new Error("Canvas viewport not found");

  const { scale, width, height } = imageSize(bounds, wanted);
  const x = (PADDING - bounds.x) * scale;
  const y = (PADDING - bounds.y) * scale;

  const page = copyOf(viewport, `translate(${x}px, ${y}px) scale(${scale})`);
  if (!notes) page.querySelectorAll(".react-flow__node-note").forEach((note) => note.remove());
  const styles = await pageStyles();

  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("class", document.documentElement.className);
  svg.classList.remove("light", "dark");
  svg.classList.add(dark ? "dark" : "light");
  const style = document.createElementNS(SVG, "style");
  const safari = navigator.vendor.startsWith("Apple");
  style.textContent = styles + STILL + EXACT + (safari ? FLAT : "");
  const frame = document.createElementNS(SVG, "foreignObject");
  frame.setAttribute("width", "100%");
  frame.setAttribute("height", "100%");
  frame.append(page);
  svg.append(style);
  if (background) {
    const paint = document.createElementNS(SVG, "rect");
    paint.setAttribute("width", "100%");
    paint.setAttribute("height", "100%");
    paint.style.fill = "var(--canvas)";
    svg.append(paint);
  }
  svg.append(frame);

  const image = new Image();
  const text = new XMLSerializer().serializeToString(svg);
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  await image.decode();

  const paper = document.createElement("canvas");
  paper.width = width;
  paper.height = height;
  const pen = paper.getContext("2d")!;
  pen.drawImage(image, 0, 0);
  return new Promise((resolve, reject) =>
    paper.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture is empty")))),
  );
}
