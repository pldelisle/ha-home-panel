// extremes: the highest and the lowest of a list by a reading, the one rule the warmest and the coolest room are chosen by.
// Pattern: one rule in core for a ranking two features need (ADR 0025's reasoning applied to a rule, ADR 0069): Climate's detail, its marks and
// the Review's Indoor card all call it, so the three never disagree about a one-room house or a tie.
// Must not: word anything, read state or the clock, or sort the list it is given in place.

/** The item with the highest reading (the first of equals) and the lowest (the last of equals); `lowest` is null when fewer than two items read. */
export function extremes<T>(
  items: readonly T[],
  read: (item: T) => number | null,
): {highest: T | null; lowest: T | null} {
  let highest: T | null = null;
  let lowest: T | null = null;
  let high = -Infinity;
  let low = Infinity;
  let count = 0;
  for (const item of items) {
    const value = read(item);
    if (value === null) continue;
    count++;
    if (value > high) {
      high = value;
      highest = item;
    }
    if (value <= low) {
      low = value;
      lowest = item;
    }
  }
  return {highest, lowest: count > 1 ? lowest : null};
}
