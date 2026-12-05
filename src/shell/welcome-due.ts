// When the welcome sheet is the house's to see (spec 42, Install 14): the first admin to open a fresh install, once for the house. It is the Welcome's own rule, the `due` it gives `firstRunDue` (first-run.ts), which holds the quiet moment, the order and the one sheet a visit.
// Pattern: a pure decision over a snapshot (Bernhardt, Functional Core, Imperative Shell): the shell reads its state into `WelcomeState`; a house that has been welcomed, has options (YAML or saved) or has not yet been read is never due,
// so a read that failed or is slow never shows the sheet to a house that has options.
// Must not: read the DOM, a store or a global, decide whether the screen is quiet or whether another first-run sheet has shown (first-run.ts does), open the sheet, or write `welcomed`.
import type {ConfigSourceName} from '../core/config-source.ts';

/** What the decision reads. */
export interface WelcomeState {
  /** The signed-in person is an admin. */
  admin: boolean;
  /** Where the options come from. */
  source: ConfigSourceName;
  /** The saved options have been read (a read that failed, or one still on its way after the first draw's wait, leaves the source `none` or `yaml` for a house that may have saved ones). */
  sourceKnown: boolean;
  /** The `welcomed` field of the house's system data, the version the sheet was closed at; undefined when the house has none. */
  welcomed: string | undefined;
  /** The system data has answered: without it the panel cannot know whether the house was welcomed. */
  dataKnown: boolean;
}

/** Whether the house is due its welcome. */
export const welcomeDue = (state: WelcomeState): boolean =>
  state.admin && state.source === 'none' && state.sourceKnown && state.welcomed === undefined && state.dataKnown;
