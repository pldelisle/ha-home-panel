// The id of What's new's sheet: the one the shell opens through the sheet host (ADR 0021), on a quiet Home after an update and from Settings.
// Pattern: a named constant for the `<owner>.<name>` id, so the shell and the settings popup name the sheet without loading the feature's code: they import this file alone, and the feature's index only when the sheet first opens.
// Must not: hold anything but the id, or import anything (it is in the entry chunk, the rest of the folder is not).

/** What's new, a sheet over the screen: the changelog's own sentences for the releases a person has not seen. */
export const WHATS_NEW_SHEET = 'whatsNew.sheet';
