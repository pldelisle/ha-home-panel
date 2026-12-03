// The Review's "new" dot (spec 45, Review 18): from the 1st to the 3rd of a month the tab's entry says "New review" until the tab has been opened once on this device that month.
// Pattern: a pure rule over a day and what the device remembers (`isNewReview`), and the device's `localStorage` read and written in a try (`seenStore`), as the weather normals' store is:
// storage that is absent or refuses reads as "cannot tell", which shows no dot rather than one that never goes away.
// Must not: read the clock (the day is passed), throw, or keep anything but the month the tab was opened in.
/** The device's key that holds the month (`2026-11`) the Review was last opened in. */
export const SEEN_KEY = 'home-panel:review-seen';

/** The days of a month the dot may show on. */
export const NEW_DAYS = 3;

/** What the device remembers: the month the tab was opened in, null for never, or undefined when the device keeps nothing (no storage, or it refuses). */
export type Seen = string | null | undefined;

/** Whether the tab's entry says "New review": the 1st to the 3rd of a month (`today` is `2026-12-02`), and the tab not opened this month on this device. */
export const isNewReview = (today: string, seen: Seen): boolean =>
  seen !== undefined && Number(today.slice(8, 10)) <= NEW_DAYS && seen !== today.slice(0, 7);

/** The device's storage for the dot, every access in a try; `get` gives undefined when there is no storage or it refuses. */
export function seenStore(storage: () => Storage | undefined = () => globalThis.localStorage): {
  get(): Seen;
  set(month: string): void;
} {
  return {
    get() {
      try {
        const store = storage();
        return store ? store.getItem(SEEN_KEY) : undefined;
      } catch {
        return undefined;
      }
    },
    set(month) {
      try {
        storage()?.setItem(SEEN_KEY, month);
      } catch {
        // nothing kept: the dot shows no more than three days
      }
    },
  };
}
