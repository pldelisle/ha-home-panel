// briefModel: the Morning brief's two parts at the wake: Today's lines, and While you slept's (still loading, unreadable, quiet or its lines).
// Pattern: Presentation Model (Fowler): the sheet draws what this returns and decides nothing; the lines come from the two chains (today.ts, slept.ts).
// Must not: read the clock or the states (everything comes through `readBrief` and the loader), word anything itself, or fetch.
import type {BriefInputs} from './inputs.ts';
import {todayLines, type BriefDeps, type BriefLine} from './today.ts';

/** While you slept, as the sheet draws it: its lines, a line that says the history could not be read, or a line that says it is being read. */
export type SleptPart = {lines: BriefLine[]} | {unavailable: true} | {loading: true};

export interface BriefModel {
  today: BriefLine[];
  /** Null: the part is not drawn. */
  slept: SleptPart | null;
  /** The history was read and has nothing to say: "A quiet night. Nothing to report." */
  quiet: boolean;
}

/** The brief of this house at the wake. */
export function briefModel(inputs: BriefInputs, deps: BriefDeps): BriefModel {
  return {today: todayLines(inputs, deps), slept: null, quiet: false};
}
