// BriefHistory: what While you slept reads of the sleep window, through the panel's statistics cache while the brief is open: the door sensors' and the people's state history
// (one request), the charger's sessions, the water heater's five-minute power and the outside temperature's five-minute minimums.
// Pattern: composition over the kit's `WindowedHistory` (lazy load, Fowler, PoEAA), as the live pill's loader is: the charger's and the water heater's windows are the very ones
// Car's history and Energy's water card ask (`sessionsWindow`, `powerWindows().fiveMin25h`), and every request starts on the hour `sleepWindow` names, so each opening of a morning
// asks the cache the same thing and the second is answered from the first (ADR 0028).
// Must not: call the API client (only the cache, through the kit), draw or word anything, decide what a line says, or keep the replies it derived from.
import type {ReactiveController} from 'lit';
import type {ResolvedConfig} from '../../core/config.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import {
  powerWindows,
  rowsOf,
  sessionsWindow,
  waterDay,
  type StatisticsWindow,
  type StatsReply,
} from '../../providers/power-history.ts';
import {chargingSessions} from '../../providers/wallbox.ts';
import {
  WindowedHistory,
  type HistoryRequest,
  type LoadContext,
  type Present,
  type WindowedHistoryDeps,
  type WindowedHistoryHost,
} from '../../ui/controllers/windowed-history.ts';
import type {SleptHistory} from './slept.ts';
import {sleepWindow} from './window.ts';

/** The three statistics windows: the charger's hours, the water heater's five minutes, and the outside temperature's. */
export interface BriefWindows {
  hours: StatisticsWindow;
  fiveMin25h: StatisticsWindow;
  outside: StatisticsWindow;
}

export type BriefFmt = Pick<Formatters, 'hourNow' | 'isoDay' | 'time24'>;

export function briefWindows(now: number, config: ResolvedConfig, fmt: BriefFmt): BriefWindows {
  const {outT, evP} = config.entities;
  return {
    hours: sessionsWindow(now, evP),
    fiveMin25h: powerWindows(now, config, fmt).fiveMin25h,
    outside: {
      start: sleepWindow(now, config.brief.sleepFrom, fmt).requestStart,
      period: '5minute',
      ids: [outT],
      types: ['min'],
    },
  };
}

/** The one state-history read: every door sensor and person the house has, from the sleep window's hour. */
export function briefHistories(
  now: number,
  config: ResolvedConfig,
  fmt: BriefFmt,
  present: Present,
  subjects: readonly string[],
): Record<string, HistoryRequest> {
  return {
    states: {
      start: sleepWindow(now, config.brief.sleepFrom, fmt).requestStart,
      ids: subjects.filter(id => present(id)),
    },
  };
}

/** The window's history from the replies; `failed` when the state history did not come back. */
export function deriveSlept(
  replies: Record<keyof BriefWindows, StatsReply>,
  config: ResolvedConfig,
  now: number,
  _fmt: BriefFmt,
  {histories, failed = []}: LoadContext,
): SleptHistory {
  const {whT, whP, evP, outT} = config.entities;
  return {
    at: now,
    states: histories.states ?? {},
    failed: failed.includes('states'),
    sessions: chargingSessions(rowsOf(replies.hours, evP)),
    water: waterDay(replies.fiveMin25h, {temperature: whT, power: whP}).p,
    outside: rowsOf(replies.outside, outT),
  };
}

export type BriefHistoryDeps = WindowedHistoryDeps<BriefFmt>;

export class BriefHistory implements ReactiveController {
  private readonly history: WindowedHistory<BriefWindows, SleptHistory, BriefFmt>;

  /** `subjects`: the door sensors' and the person entities' ids, read at each load. */
  constructor(host: WindowedHistoryHost, deps: () => BriefHistoryDeps, subjects: () => readonly string[]) {
    this.history = new WindowedHistory<BriefWindows, SleptHistory, BriefFmt>(host, deps, {
      windows: briefWindows,
      histories: (now, config, fmt, present) => briefHistories(now, config, fmt, present, subjects()),
      derive: deriveSlept,
      tag: 'home-panel brief history',
    });
    // last: Lit connects a controller added to a connected host at once
    host.addController(this);
  }

  hostConnected(): void {
    this.history.hostConnected();
  }

  hostUpdate(): void {
    this.history.hostUpdate();
  }

  hostDisconnected(): void {
    this.history.hostDisconnected();
  }

  /** What the last load read; null before it, or once it is another config's. */
  get data(): SleptHistory | null {
    return this.history.data;
  }

  /** The last load failed: the part says the history could not be read. */
  get failed(): boolean {
    return this.history.error !== null;
  }
}
