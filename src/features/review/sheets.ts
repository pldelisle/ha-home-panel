// The ids of the sheets the Review asks the shell for: each card asks for its sheet, and `<hp-review-pane>` answers (ADR 0021).
// Pattern: a named constant for the `<owner>.<name>` id of ADR 0021, so a sheet is asked for by a name the compiler checks.
// Must not: hold anything but the ids.

/** The electricity sheet: the use per day, then every figure with its comparison. */
export const POWER_SHEET = 'review.power';

/** The Costs sheet: the cost per day, then bought, sold, the fixed costs, the total and the price of a kWh. */
export const COSTS_SHEET = 'review.costs';

/** The Where it went sheet: the uses as bars, then every use ranked with its share, its cost and its change from last year. */
export const DEVICES_SHEET = 'review.devices';

/** The Rhythm sheet: the month's hours beside the month before's, then the busiest hour and the highest hours of import and export. */
export const RHYTHM_SHEET = 'review.rhythm';

/** The Weather sheet: the daily mean in its band beside the normal, the precipitation per day, every figure against the normal, and where they come from. */
export const WEATHER_SHEET = 'review.weather';

/** The Indoor sheet: every room in a table sortable by any column, with its daily means as small bars. */
export const INDOOR_SHEET = 'review.indoor';

/** The Heat pump sheet: its electricity per day against the day's degree days, then every figure. */
export const HEAT_PUMP_SHEET = 'review.heatPump';

/** The Car sheet: the km of each day, the charging sessions, then every figure. */
export const CAR_SHEET = 'review.car';

/** The Solar sheet: the production of each day, then every figure. */
export const SOLAR_SHEET = 'review.solar';

/** The Battery sheet: what it took and gave each day, then every figure, a table per battery when there are several. */
export const BATTERY_SHEET = 'review.battery';

/** The Water sheet: what the house used each day, then every figure. */
export const WATER_SHEET = 'review.water';

/** The Gas sheet: each day's gas against its degree days with the fitted line, then every figure and the split. */
export const GAS_SHEET = 'review.gas';

/** A household's own figure: its value each day, then the figure against last year; the figure is the request's `index`. */
export const FIGURE_SHEET = 'review.figure';

/** The summary's sheet: the observations the summary is written from, in the panel's language. */
export const SUMMARY_SHEET = 'review.summary';

/** About this review, the cover's sheet: where the figures come from, what was left out and why, and what leaves the house. */
export const ABOUT_SHEET = 'review.about';
