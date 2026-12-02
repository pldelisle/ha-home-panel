// The ids of the sheets the Car asks the shell for: a tile of the page, Home's tile and the live pill ask for the detail, the history card for the history; the pane answers both.
// Pattern: a named constant for the `<owner>.<name>` id of ADR 0021, so a sheet is asked for by a name the compiler checks.
// Must not: hold anything but the ids, or be imported by the shell for more than naming it.

/** The detail: a sheet over the page that leads with the part's history (`{sel}` names the part), whichever tab is shown. */
export const DETAIL_SHEET = 'car.detail';

/** The charging history: the 30 days' bars, the sessions and the last plug-in, over the screen on a tablet and a phone alike. */
export const HISTORY_SHEET = 'car.history';
