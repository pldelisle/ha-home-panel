// The ids of the sheets Lights asks the shell for, and the readers of what they are asked to show, for the tiles, the sheets, the descriptor and the page.
// Pattern: a named constant for the `<owner>.<name>` id of ADR 0021, so the sheet is asked for by a name the compiler checks, and readers
// that turn the sheet host's `unknown` detail back into what the tile asked.
// Must not: hold anything but the ids and the readers, or be imported by the shell.

/** A room's sheet, over the Lights dashboard: its request says which room (`{key}`). Under Liquid Glass it fills the screen, the control first and the room's history below. */
export const ROOM_SHEET = 'lights.room';

/** The history that leads with a chart: a lamp's (`{unit}`: the button's entity id). */
export const HISTORY_SHEET = 'lights.history';

/** The key of the room the sheet is asked to show, or undefined for any other detail: the descriptor binds it to the pane. */
export const roomKeyOf = (detail: unknown): string | undefined => {
  const key = (detail as {key?: unknown} | null | undefined)?.key;
  return typeof key === 'string' ? key : undefined;
};

/** What the history sheet was asked to show: a lamp by its button's entity id. Undefined for any other detail. */
export type HistorySubject = {kind: 'lamp'; unit: string};

export const historyOf = (detail: unknown): HistorySubject | undefined => {
  const unit = (detail as {unit?: unknown} | null | undefined)?.unit;
  return typeof unit === 'string' ? {kind: 'lamp', unit} : undefined;
};
