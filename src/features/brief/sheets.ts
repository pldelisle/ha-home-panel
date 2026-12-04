// The id of the Morning brief's sheet: the one the shell opens through the sheet host (ADR 0021) on a touch wake, and the smart stack's card asks for.
// Pattern: a named constant for the `<owner>.<name>` id, so the shell names the sheet without loading the feature's code: it imports this file alone and the feature's index only when the brief first opens.
// Must not: hold anything but the id, or import anything (it is in the entry chunk, the rest of the folder is not).

/** The Morning brief, a sheet over the screen on a tablet. */
export const BRIEF_SHEET = 'brief.sheet';
