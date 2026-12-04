// ClimateNotes: the controller that loads the rooms' anomaly notes (spec 37) through the panel's statistics cache while its host shows a room, and keeps them as long as the cache would.
// Pattern: composition over the kit's `WindowedHistory` (lazy load, Fowler, PoEAA), as Energy's loader is: this says which windows (the rooms' daily temperatures and the challenge reads Energy asks too,
// so the cache answers the second pane) and what derives them (notes.ts); the kit says when to ask. Its owner says when it is wanted (a room's tile while the page is shown, the detail sheet while it is open).
// Must not: call the API client (only the cache, through the kit), draw or word anything, or keep what it derived from.
import type {ReactiveController} from 'lit';
import type {ResolvedConfig} from '../../core/config.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import {challengeDays, challengeHistory, challengeRateWindow} from '../../providers/hilo.ts';
import {dayKeys, type StatisticsWindow} from '../../providers/power-history.ts';
import {notedWindow, roomTemperatureWindow, type Has} from '../../providers/reference-days.ts';
import {
  WindowedHistory,
  type LoadContext,
  type Replies,
  type WindowedHistoryDeps,
  type WindowedHistoryHost,
  type WindowedHistoryView,
} from '../../ui/controllers/windowed-history.ts';
import {roomNotes, type RoomNote} from './notes.ts';

/** The two windows: the rooms' daily mean temperatures for 33 days, and the rate's daily maximum (the challenge days); neither asks anything with `anomaly_notes: false`. */
export interface ClimateNoteWindows {
  rooms33: StatisticsWindow;
  challenge33: StatisticsWindow;
}

/** What the notes are: the rooms' that stood out yesterday, by the room's key. */
export interface ClimateNotesData {
  at: number;
  notes: ReadonlyMap<string, RoomNote>;
}

/** The formats the notes read: the day keys. */
export type ClimateNotesFormats = Pick<Formatters, 'isoDay' | 'hourNow'>;

/** What it asks of the panel, read at each use. */
export type ClimateNotesDeps = WindowedHistoryDeps<ClimateNotesFormats>;

export function climateNoteWindows(
  now: number,
  config: Pick<ResolvedConfig, 'entities' | 'rooms' | 'anomalyNotes'>,
  _fmt: unknown,
  present?: Has,
): ClimateNoteWindows {
  return {
    rooms33: notedWindow(roomTemperatureWindow(now, config), config.anomalyNotes, present),
    challenge33: notedWindow(challengeRateWindow(now, config), config.anomalyNotes, present),
  };
}

/** The rooms' notes from the replies, Hilo's challenge days set aside. */
export function deriveClimateNotes(
  replies: Replies<ClimateNoteWindows>,
  config: ResolvedConfig,
  now: number,
  fmt: ClimateNotesFormats,
  {histories, states}: LoadContext,
): ClimateNotesData {
  if (!config.anomalyNotes) return {at: now, notes: new Map()};
  const challenge = challengeDays(replies.challenge33, histories['challenge'] ?? {}, states, config, fmt.isoDay);
  return {at: now, notes: roomNotes(replies.rooms33, config, dayKeys(now, fmt), fmt.isoDay, challenge)};
}

export class ClimateNotes implements ReactiveController {
  private readonly history: WindowedHistory<ClimateNoteWindows, ClimateNotesData, ClimateNotesFormats>;

  /** `wanted` narrows the host's `active`: a tile of the heat pump or the house, or a pane whose detail sheet is shut, asks nothing. */
  constructor(host: WindowedHistoryHost, deps: () => ClimateNotesDeps, wanted: () => boolean = () => true) {
    const view: WindowedHistoryView = {
      requestUpdate: () => host.requestUpdate(),
      get active() {
        return host.active && wanted();
      },
    };
    this.history = new WindowedHistory<ClimateNoteWindows, ClimateNotesData, ClimateNotesFormats>(view, deps, {
      windows: climateNoteWindows,
      histories: (now, config, _fmt, present) => ({challenge: challengeHistory(now, config, present)}),
      derive: deriveClimateNotes,
      tag: 'home-panel climate notes',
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

  /** The rooms' notes of the last load; none before it. */
  get notes(): ReadonlyMap<string, RoomNote> {
    return this.history.data?.notes ?? NONE;
  }
}

const NONE: ReadonlyMap<string, RoomNote> = new Map();
