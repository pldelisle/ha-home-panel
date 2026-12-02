// The entity picker's search and keys: which options a typed word leaves, and what a key does to the list.
// Pattern: pure functions beside their element (ADR 0005), after the WAI-ARIA Authoring Practices' "Editable Combobox With List Autocomplete": Down opens the list on its first option (Alt+Down opens it
// without moving), Up opens it on its last, both wrap, Alt+Up closes it, Enter accepts the active option, Escape closes the list and, with the list shut, clears the box. Home, End, Left and Right are the
// text box's own (they move its insertion point), as the pattern has it; with an option active they also take the visual focus back to the box.
// A match is case and accent insensitive, on the name, the room and the id together, every word typed having to be in one of them. At most fifty rows are drawn, with the number left over.
// Must not: read an element, an event or the DOM's focus (the element does), or keep a choice.
import type {PickerOption} from './picker-options.ts';

/** The rows drawn at most; the line under them says how many more match. */
export const MAX_ROWS = 50;

/** Case, accents and runs of spaces do not matter to a match. */
export const fold = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

const hasAll = (haystack: string, words: readonly string[]): boolean => words.every(word => haystack.includes(word));

/** The options that hold every word of `query`, the first `limit` of them, and how many more match. An empty query matches all. */
export function match(
  options: readonly PickerOption[],
  query: string,
  limit = MAX_ROWS,
): {rows: PickerOption[]; more: number} {
  const words = fold(query).split(' ').filter(Boolean);
  const all =
    words.length === 0 ? [...options] : options.filter(o => hasAll(fold(`${o.name} ${o.room} ${o.id}`), words));
  return {rows: all.slice(0, limit), more: Math.max(0, all.length - limit)};
}

/** What a key does: the list's new state, and whether the active option is accepted or the box cleared. */
export interface KeyEffect {
  open: boolean;
  /** The index of the active option among the rows, -1 for none. */
  active: number;
  accept: boolean;
  /** The box is emptied and the choice with it (Escape with the list shut). */
  clear?: boolean;
  /** The text box still does what the key does (Home, End, Left, Right move its insertion point). */
  native?: boolean;
}

const CARET_KEYS = new Set(['Home', 'End', 'ArrowLeft', 'ArrowRight']);

/** What `key` does with the list as it stands, or null for a key the picker leaves to the text box (and to whatever holds the picker: an Escape in an empty box is the sheet's). */
export function keyEffect(
  key: string,
  alt: boolean,
  state: {open: boolean; active: number; count: number; empty?: boolean},
): KeyEffect | null {
  const {open, active, count, empty = false} = state;
  if (CARET_KEYS.has(key)) return open && active >= 0 ? {open, active: -1, accept: false, native: true} : null;
  switch (key) {
    case 'ArrowDown':
      if (alt) return {open: true, active, accept: false};
      return {open: true, active: count === 0 ? -1 : open ? (active + 1) % count : 0, accept: false};
    case 'ArrowUp':
      if (alt) return open ? {open: false, active: -1, accept: false} : null;
      return {open: true, active: count === 0 ? -1 : open && active > 0 ? active - 1 : count - 1, accept: false};
    case 'Enter':
      return open && active >= 0 && active < count ? {open: false, active: -1, accept: true} : null;
    case 'Escape':
      if (open) return {open: false, active: -1, accept: false};
      return empty ? null : {open: false, active: -1, accept: false, clear: true};
    default:
      return null;
  }
}
