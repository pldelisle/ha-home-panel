// The quiet screen: whether nothing is open on the screen, so that something that waits for a quiet moment (the welcome, What's new, the tour; spec 42) may open now.
// Pattern: a pure predicate over a snapshot of what the shell has open (a plain value in, a boolean out; Bernhardt, Functional Core, Imperative Shell), so each of the three waiting sheets asks the same question and the shell is the
// only place that knows how to read its own state into the snapshot.
// Must not: read the DOM, a global or the shell's state itself (the shell fills the snapshot), decide what is allowed to open or in which order (the caller does), or hold state.

/** What the shell has open, each as a plain yes or no. */
export interface ScreenActivity {
  /** A sheet is open over the page (the sheet host has one). */
  sheet: boolean;
  /** A confirmation or an editor in the kit's dialog is open. */
  dialog: boolean;
  /** The page is being arranged (edit mode). */
  editing: boolean;
  /** The screen is asleep or waking (the idle screen). */
  idle: boolean;
  /** A popup the shell keeps (the settings popup, the Status checks) is open. */
  popup: boolean;
}

/** True when no sheet, dialog, popup, edit mode or idle screen is open: the next quiet moment. */
export const isQuietScreen = (activity: ScreenActivity): boolean =>
  !activity.sheet && !activity.dialog && !activity.editing && !activity.idle && !activity.popup;
