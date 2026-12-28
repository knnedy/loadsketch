export const MAX_NODES = 500;
export const MAX_EDGES = 1000;
export const MAX_ID_LENGTH = 200;
export const MAX_LABEL_LENGTH = 200;
export const MAX_NOTE_LENGTH = 20_000;
export const MAX_COORDINATE = 1_000_000;
export const MAX_SIZE = 20_000;

// Next.js refuses server action requests over 1 MB, so saves stop below it.
export const MAX_SAVE_BYTES = 950_000;

// Longer text than any design can be is refused before it is read.
export const MAX_PASTE_LENGTH = 4_000_000;
