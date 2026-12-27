import { CARD } from "./kinds";

// The distances that templates and Tidy up share, from one card to the next.
export const STEP = { x: CARD.width + 64, y: CARD.height + 80 };
// Inside a group: the space around its cards, and the row its name is in.
export const PAD = 20;
export const TITLE = 44;
export const NOTE_GAP = 48;
