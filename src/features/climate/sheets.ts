// The ids of the sheets Climate asks the shell for: a thermostat's or the heat pump's tile asks for the detail, and the cards and figures of the dashboard for the history; the dashboard's sheets (climate-pane.ts) answer to them.
// Pattern: a named constant for the `<owner>.<name>` id of ADR 0021, so the sheet is asked for by a name the compiler checks.
// Must not: hold anything but the ids, or be imported by the shell.

/** A room's, the heat pump's or the house's detail: a sheet over the screen on every shape, whichever page asked (the dashboard's tile, a room view's, Home's). It opens with `{sel}`: the room's key, `hp` or `house`. */
export const DETAIL_SHEET = 'climate.detail';

/** The history that leads with a chart: the house's, or the room's a figure names. It opens with `{sel}` too, and its range tabs are the bar's range. */
export const HISTORY_SHEET = 'climate.history';
