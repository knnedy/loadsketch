import { SITE } from "./site";

// GitHub fails on addresses that are a little longer. Someone who has to sign in
// first is sent there with the address packed into another one.
export const LONGEST = 6000;
export const MOST_WORDS = 1000;
const TITLE = 70;

export interface Report {
  words: string;
  // Only when the person chose to send the design along.
  design?: { link: string; results: string };
}

const packed = (address: string) => encodeURIComponent(address).length;

function titleOf(words: string) {
  const [line] = words.trim().split("\n");
  const letters = [...line];
  return letters.length > TITLE ? `${letters.slice(0, TITLE).join("").trimEnd()}…` : line;
}

// As plain text, because names in a design could mean something on GitHub.
const plain = (text: string) => `\`\`\`text\n${text.replaceAll("`", "'")}\n\`\`\``;

function addressOf(words: string, design?: Report["design"], link?: string) {
  const body = [words, ...(design ? [`The results said:\n${plain(design.results)}`, link] : [])].join("\n\n");
  return `${SITE.issues}/new?${new URLSearchParams({ title: titleOf(words), body })}`;
}

// The address of a new issue with everything filled in. Nothing is sent until
// the person sends it there. `tooLarge` when the design has to be pasted by hand.
export function reportAddress({ words, design }: Report): { address: string; tooLarge: boolean } {
  const text = words.trim();
  const whole = addressOf(text, design, design && `[Open the design](${design.link})`);
  if (packed(whole) <= LONGEST) return { address: whole, tooLarge: false };

  const alone = design && addressOf("", design, `[Open the design](${design.link})`);
  const tooLarge = !!alone && packed(alone) > LONGEST / 2;
  const link = tooLarge ? "Paste the link to the design here:" : design && `[Open the design](${design.link})`;
  // Letters of some languages take nine times the room.
  let letters = [...text];
  let address = addressOf(text, design, link);
  while (packed(address) > LONGEST && letters.length > 1) {
    letters = letters.slice(0, Math.floor(letters.length * 0.9));
    address = addressOf(`${letters.join("")}…`, design, link);
  }
  return { address, tooLarge };
}
