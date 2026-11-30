// The ids of the sheets the device tiles ask the shell for (ADR 0021), shared by every feature that places those tiles.
// Pattern: named constants for the `<owner>.<name>` ids, so a sheet is asked for by a name the compiler checks; the owner is the feature
// whose pane draws the sheet (Security draws the lock's), and that feature re-exports the id from its own `sheets.ts`.
// Must not: hold anything but the ids, or be imported by the shell.

/** A lock's sheet (its actions, its latch, its battery), drawn by the Security pane over the screen on every tab: its request says which lock (`{id}`). */
export const LOCK_SHEET = 'security.lock';
