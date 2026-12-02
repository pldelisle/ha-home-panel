// lastOf: a function that remembers its last answer, as long as it is asked with the very same arguments.
// Pattern: single-slot memoisation (Michie, "Memo functions") keyed on object identity; the store hands the same `hass` and config to every reader until Home Assistant sends a new state, so the
// readers of a library that asks one question hundreds of times (is this id a device the house counts?) work the house out once for each state it is given.
// Must not: compare arguments by value, keep more than the last answer, hold anything but that answer, or be used with arguments that are mutated in place.

/** `read`, answering from memory while called with the same objects as last time. */
export function lastOf<Args extends readonly object[], Result>(
  read: (...args: Args) => Result,
): (...args: Args) => Result {
  let last: {args: Args; result: Result} | undefined;
  return (...args: Args): Result => {
    if (last && last.args.every((arg, i) => arg === args[i])) return last.result;
    const result = read(...args);
    last = {args, result};
    return result;
  };
}
