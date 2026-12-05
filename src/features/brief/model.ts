// briefModel: the Morning brief's two parts at the wake: Today's lines, and While you slept's (still loading, unreadable, quiet or its lines).
// Pattern: Presentation Model (Fowler): the sheet draws what this returns and decides nothing; the lines come from the two chains (today.ts, slept.ts), the window from `sleepWindow`.
// Must not: read the clock or the states (everything comes through `readBrief` and the loader), word anything itself, or fetch.
import type {BriefInputs} from './inputs.ts';
import {sleptLines, type SleptHistory} from './slept.ts';
import {todayLines, type BriefDeps, type BriefLine} from './today.ts';
import {sleepWindow} from './window.ts';

/** While you slept, as the sheet draws it: its lines, a line that says the history could not be read, or a line that says it is being read. */
export type SleptPart = {lines: BriefLine[]} | {unavailable: true} | {loading: true};

export interface BriefModel {
  today: BriefLine[];
  slept: SleptPart;
  /** The history was read and has nothing to say: "A quiet night. Nothing to report." */
  quiet: boolean;
}

/** What the loader has of the sleep window: its last read, whether that failed, and the window's start. */
export interface SleptState {
  history: SleptHistory | null;
  failed: boolean;
  sleepFrom: number;
}

/** The brief of this house at the wake. */
export function briefModel(inputs: BriefInputs, {history, failed, sleepFrom}: SleptState, deps: BriefDeps): BriefModel {
  const today = todayLines(inputs, deps);
  if (failed || history?.failed) return {today, slept: {unavailable: true}, quiet: false};
  if (!history) return {today, slept: {loading: true}, quiet: false};
  const window = sleepWindow(history.at, sleepFrom, deps.fmt);
  const lines = sleptLines(inputs, history, window, deps);
  return {today, slept: {lines}, quiet: lines.length === 0};
}
