// airBar, airLayout and the item keys: what Air is as a dashboard (spec 44, ADR 0047): the header bar's properties and the default items of the page, from the house's inputs.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), after Climate's `dashboard.ts`: inputs in, the bar's chips and the ordered keys of the page out, every word through `deps.t`.
// The page is a room air card for each purifier, the outside card and the pollen the station reports; a purifier's readings are not on the page but in its sheet (a tap on its card), so a house with four purifiers is not a wall
// of reading tiles. A house with no purifier has none of its cards, one with no station no outside card and no pollen.
// Must not: import Lit or the DOM, read an entity (`readAir` does), read the clock, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {Item, Size} from '../../core/layout.ts';
import {POLLEN_KINDS, type AirRoomInputs, type PollenKind} from '../../providers/mila.ts';
import type {Chip} from '../../ui/card-parts.ts';
import type {HeaderBarView} from '../../ui/feature.ts';
import {METRICS, type Metric} from './history.ts';
import type {AirInputs} from './inputs.ts';
import {airHead} from './model.ts';

/** The key of the card that is one of a kind: the outside air, the station's reading and its charts. */
export const OUTSIDE_KEY = 'air:outside';

export const ROOM_PREFIX = 'air:room:';
export const METRIC_PREFIX = 'air:metric:';
export const POLLEN_PREFIX = 'air:pollen:';

/** The key of a purifier's card (the fan's entity id names it) and the purifier it names. */
export const roomKey = (fanId: string): string => `${ROOM_PREFIX}${fanId}`;
export const fanOfKey = (key: string): string => key.slice(ROOM_PREFIX.length);

/** The key of one reading of one purifier's room, and what it names: the fan's entity id has no colon, so the last colon splits them. */
export const metricKey = (fanId: string, metric: Metric): string => `${METRIC_PREFIX}${fanId}:${metric}`;
export function metricOfKey(key: string): {fanId: string; metric: Metric} | undefined {
  const rest = key.slice(METRIC_PREFIX.length);
  const at = rest.lastIndexOf(':');
  const metric = rest.slice(at + 1);
  return at > 0 && metric in METRICS ? {fanId: rest.slice(0, at), metric: metric as Metric} : undefined;
}

/** The key of one of the station's four pollen reports, and the kind a key names. */
export const pollenKey = (kind: PollenKind): string => `${POLLEN_PREFIX}${kind}`;
export const pollenOfKey = (key: string): PollenKind | undefined => POLLEN_KINDS.find(kind => pollenKey(kind) === key);

/** Whether the room's device has the sensor of a reading: a reading it lacks has no tile. */
export const hasMetric = (room: AirRoomInputs, metric: Metric): boolean => room.sensors[metric] !== undefined;

/** The station reports pollen: any of its four reports has a status, and then the four tiles are drawn, a report it lacks as "No reading". */
export const hasPollen = ({outside}: Pick<AirInputs, 'outside'>): boolean =>
  outside !== null && POLLEN_KINDS.some(kind => outside.readings.pollen[kind] !== null);

/** The outside air: the station's index, or the AQHI the config names when there is no station; either has the charts the card opens. */
export const hasOutside = ({outside, aqhiId}: Pick<AirInputs, 'outside' | 'aqhiId'>): boolean =>
  outside !== null || aqhiId !== null;

/** What the bar's words are made with. */
export interface AirBarDeps {
  t: Translate;
  fmt: Formatters;
}

/**
 * The bar of the page: the Air badge and name, the sub-line the pane's header had ("1 purifier · Moderate · Office: PM2.5 20"), and the chips "Moderate" (the worst room) and "Outside good" (the station), each left out
 * when the house has no reading for it. Air has no range choice in its bar: a reading's sheet has its own tabs (Day, Week, Month), as the old pane's header did.
 */
export function airBar(inputs: AirInputs, deps: AirBarDeps): HeaderBarView {
  const {summary, level, outside} = airHead(inputs, deps);
  const chips: Chip[] = [
    ...(level === null ? [] : [{icon: 'aq' as const, text: level}]),
    ...(outside === null ? [] : [{icon: 'wind' as const, text: outside}]),
  ];
  return {icon: 'aq', color: 'var(--ok)', heading: deps.t('air.title'), sub: summary, chips};
}

const item = (key: string, size: Size): Item => ({key, size});

/**
 * The items of the page with nothing saved, the same for a phone, a tablet and a wide screen (a `w` and an `l` are the phone's full width): each purifier's card (`l`, two side by side on a tablet), the outside card (`w`) and the four pollen reports (`s`).
 * No reading has a tile of its own by default: a purifier's seven readings are in its sheet, a tap on its card away (a reading can still be added from the library). A house with no purifier has no room card, one with no station
 * and no AQHI no outside card, one whose station reports no pollen none.
 */
export function airLayout(inputs: AirInputs): Item[] {
  return [
    ...inputs.rooms.map(room => item(roomKey(room.fanId), 'l')),
    ...(hasOutside(inputs) ? [item(OUTSIDE_KEY, 'w')] : []),
    ...(hasPollen(inputs) ? POLLEN_KINDS.map(kind => item(pollenKey(kind), 's')) : []),
  ];
}
