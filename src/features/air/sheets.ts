// The ids of the sheets Air asks the shell for: the card and a tile ask for them, the registry's descriptor and the pane answer to them.
// Pattern: named constants for the `<owner>.<name>` ids of ADR 0021, so a sheet is asked for by a name the compiler checks.
// Must not: hold anything but ids, or be imported by the shell.

/** The detail, every room and the outside air: a sheet over the screen on every shape, which Home's tile (on a phone) and a room view's button open (the dashboard's page is its items). */
export const DETAIL_SHEET = 'air.detail';
/** A reading's history, over the screen on every tab: its request says which reading of which room (`{metric, room}`, and `controls` for a room's card), and the pane draws it. */
export const HISTORY_SHEET = 'air.history';
/** The outside air's sheet: the station's charts first, then the station's words and the pollen. The outside card and the pollen tiles ask for it; the pane draws it. */
export const OUTSIDE_SHEET = 'air.outside';
