// The ids of the sheets Weather asks the shell for, in one place for the pane, the items and the registry.
// Pattern: named constants for the `<owner>.<name>` ids of ADR 0021, so a sheet is asked for by a name the compiler checks.
// Must not: hold anything but ids, or be imported by the shell for more than naming a sheet.

/** A figure tile's history, over the screen on every tab: its request says which tile (`{key}`), and the pane draws it. */
export const HISTORY_SHEET = 'weather.history';
/** The hero's sheet: the last seven days first, then the alerts, the text forecast, the next hours, the days and the season. */
export const FORECAST_SHEET = 'weather.forecast';
/** The Sun card's sheet: the day's sun, its arc and its events. */
export const SUN_SHEET = 'weather.sun';
/** The Radar card's sheet: the map larger, with the note that says what its colours are. */
export const RADAR_SHEET = 'weather.radar';
