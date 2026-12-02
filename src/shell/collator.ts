// collatorOf: the collator of a locale, built once, for every list the shell sorts by a name a person reads (the rooms, the library).
// Pattern: a memo (Fowler, "Lazy Initialization") over `Intl.Collator`, which is costly to build and asked for on every change of the house; the memo is pure, it only saves the building.
// Must not: read the DOM or a global but `Intl`, hold anything but the collators, or sort (its callers do).

const collators = new Map<string, Intl.Collator>();

/** The collation of a locale tag or a language: accents and case do not decide, as a person reads a list. */
export function collatorOf(locale: string): Intl.Collator {
  let collator = collators.get(locale);
  if (!collator) collators.set(locale, (collator = new Intl.Collator(locale)));
  return collator;
}
