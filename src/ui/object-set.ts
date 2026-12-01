// The drawn objects of a hero card, fetched once: the same lazy chunk the device tile draws from (ADR 0041), asked for the first time a card has a picture to draw.
// Pattern: a memoised dynamic import (MDN, import()) behind a small function, so the shell's bundle knows the names (object-keys.ts) and not the drawings.
// Must not: hold a drawing of its own, draw anything, or keep a failed fetch (the next update asks again).
import type {ObjectKey} from './object-keys.ts';

export type Drawings = Readonly<Record<ObjectKey, string>>;

let drawings: Drawings | undefined;
let loading: Promise<Drawings> | undefined;

/** The set once it has arrived, or undefined before. */
export const loadedDrawings = (): Drawings | undefined => drawings;

/** Asks for the set; every caller shares one request, and a failed one is forgotten so the next ask tries again. */
export function loadDrawings(): Promise<Drawings> {
  loading ??= import('./objects/objects.ts').then(
    set => (drawings = set.DRAWINGS),
    (error: unknown) => {
      loading = undefined;
      throw error;
    },
  );
  return loading;
}
