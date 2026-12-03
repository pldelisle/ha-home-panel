// The ids of the sheets Weather asks the shell for, in one place for the pane, the items and the registry.
// Pattern: named constants for the `<owner>.<name>` ids of ADR 0021, so a sheet is asked for by a name the compiler checks.
// Must not: hold anything but ids, or be imported by the shell for more than naming a sheet.

/**
 * The detail sheet of a Weather card, over the screen on every tab: its request says which card (`{kind, day?, chart?}`, `sheet-data.ts`), and the pane draws it. The hero, the Conditions card
 * and a day of the list open the Conditions sheet; every other card its own.
 */
export const WEATHER_SHEET = 'weather.sheet';
/** The Radar card's sheet: the map larger, with the note that says what its colours are. */
export const RADAR_SHEET = 'weather.radar';
