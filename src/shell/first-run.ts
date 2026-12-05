// Which first-run sheet is due now, and whether the screen is quiet enough to show one (spec 42, "Welcome, tour, What's new"): the Welcome, What's new and the Tour wait for a quiet moment, and at most one shows per visit, in that order.
// Pattern: a pure decision, functional core (Bernhardt, "Boundaries"): the shell reads its own state into `Quiet` and `Due`, asks `firstRunDue` and opens what it answers; a sheet joins the order by one name in `FIRST_RUN_ORDER`,
// so the Tour is one line here and its own rule of when it is due.
// Must not: read the DOM, the clock, the settings or the person's data (every input is passed in), open anything, or know what a sheet says.

/** The first-run sheets, in the order they are offered: the one that comes first is shown, the others wait for the next visit. */
export const FIRST_RUN_ORDER = ['welcome', 'whats-new', 'tour'] as const;

export type FirstRunSheet = (typeof FIRST_RUN_ORDER)[number];

/** What the shell knows of the screen: each is true when something else has it. */
export interface Quiet {
  /** A sheet is open over the page (the host's `shown`). */
  sheet: boolean;
  /** The settings popup or the Status checks are open. */
  popup: boolean;
  /** A dialog, the kit's `<hp-dialog>`, is open (Reset, a page's rename or delete). */
  dialog: boolean;
  /** A page is being arranged (edit mode is not `viewing`). */
  editing: boolean;
  /** The screen is asleep or waking: the idle clock is up. */
  idle: boolean;
}

/** No sheet, popup, dialog, edit mode or idle screen is open: a first-run sheet may come up. */
export const quietScreen = ({sheet, popup, dialog, editing, idle}: Quiet): boolean =>
  !sheet && !popup && !dialog && !editing && !idle;

/** Which sheets are due, by their own rules (each says when it is: the person's data, the house's, the page shown). */
export type Due = Readonly<Partial<Record<FirstRunSheet, boolean>>>;

/**
 * The sheet to show now, or null: the first of `FIRST_RUN_ORDER` that is due, on a quiet screen, when no first-run sheet has shown this visit.
 * The ones passed over are due still at the next visit.
 */
export function firstRunDue(due: Due, quiet: boolean, shownThisVisit: boolean): FirstRunSheet | null {
  if (!quiet || shownThisVisit) return null;
  return FIRST_RUN_ORDER.find(sheet => due[sheet] === true) ?? null;
}
