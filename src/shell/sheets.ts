// The ids of the shell's own sheets and popup: the phone's More sheet, the tablet's Rooms sheet, the library and House settings, which the host opens by id, and the settings popup, which the
// host only registers (a popup has no id, so the id is the name the accessibility spec and its coverage test scan it by).
// Pattern: a named constant for the `<owner>.<name>` id of ADR 0021, as each feature's `sheets.ts` does for its own, so a sheet is
// asked for by a name the compiler checks and a test can import the list instead of parsing the shell's text.
// Must not: hold anything but ids, or import anything.

/** The phone's More sheet, the first element sheet of the host. */
export const MORE_SHEET = 'shell.more';

/** The tablet's Rooms sheet, which the dock's Rooms entry opens (ADR 0043): a row for each room of the house. */
export const ROOMS_SHEET = 'shell.rooms';

/** The library of the page being arranged, which the edit bar's Add button opens (spec 40): what can be put on the page, by group. */
export const LIBRARY_SHEET = 'shell.library';

/** House settings (spec 42): every option of the config, edited on screen by an admin; the settings popup's House settings opens it. */
export const HOUSE_SETTINGS_SHEET = 'shell.houseSettings';

/** The welcome (spec 42, Install 14): what the panel found in a fresh install, shown once to the first admin at a quiet moment. */
export const WELCOME_SHEET = 'shell.welcome';

/** The settings popup behind the gear: Escape or a tap outside closes it. */
export const SETTINGS_POPUP = 'shell.settings';

/** The popups the shell keeps open itself (the Status checks' id is the live feature's, `STATUS_SHEET`). */
export const SHELL_POPUPS: readonly string[] = [SETTINGS_POPUP];
