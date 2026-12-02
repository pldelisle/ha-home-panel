// The ids of the sheets the Review asks the shell for: the electricity card asks for its sheet, and `<hp-review-pane>` answers (ADR 0021).
// Pattern: a named constant for the `<owner>.<name>` id of ADR 0021, so a sheet is asked for by a name the compiler checks.
// Must not: hold anything but the ids.

/** The electricity sheet: the use per day, then every figure with its comparison (the electricity card and the cover ask for it). */
export const POWER_SHEET = 'review.power';
