// climateBar, climateLayout and the item keys: what Climate is as a dashboard (spec 44, ADR 0047): the header bar's properties and the default items of the page, from the house's inputs.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core): inputs in, the bar's chips and the ordered keys of the page out, every word through `deps.t`, so the first pane that
// is a dashboard is a table test in Node and the next panes copy a shape: `<subject>Bar(inputs, deps): HeaderBarView`, `<subject>Layout(inputs): LayoutItem[]` and the keys the item kinds (`kinds.ts`) are named by.
// The page is one hero for the whole house, a thermostat tile for each room and each heat pump, the card that sets every room, four figures and the history; a house with no thermostat and no heat pump has none of them.
// Must not: import Lit or the DOM, read an entity (`readClimate` does), read the clock, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import {temperatureFigure, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {RoomNameDeps} from '../../core/i18n/room-name.ts';
import type {Item, Size} from '../../core/layout.ts';
import type {HeaderBarView} from '../../ui/feature.ts';
import type {Chip} from '../../ui/card-parts.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import {averageTemperature, heatingCount, degreesOf, runningCount} from './items.ts';
import {comfortLine} from './headline.ts';
import type {ClimateInputs} from './inputs.ts';

/** The keys of the items that are one of a kind: the whole house's card, the card that sets every room and the history. */
export const HOUSE_KEY = 'climate:house';
export const ALL_KEY = 'climate:all';
export const HISTORY_KEY = 'climate:history';
/** The rooms as one list (the person's list view of the page, `dashboard.list`): drawn in place of the thermostat tiles, never saved in a layout. */
export const ROOMS_KEY = 'climate:rooms';

/** The figures, in the order the page draws them: each is the key `climate:figure:<id>` and the detail tile of the house it reads, by its place in the model's list. */
export const FIGURES = ['warmest', 'coolest', 'heating', 'span'] as const;
export type FigureId = (typeof FIGURES)[number];

export const FIGURE_PREFIX = 'climate:figure:';
export const THERMOSTAT_PREFIX = 'thermostat:';
/** The prefix of a room's temperature chart card, `climate:room-chart:<area_id>` (spec 44, a room's dashboard). */
export const ROOM_CHART_PREFIX = 'climate:room-chart:';

/** The first heat pump's tile, `climate:hp`, and the prefix of each other's, `climate:hp:<entity>`: the unit's own key (`HeatPumpSpec.key`) after `climate:`. */
export const HP_KEY = 'climate:hp';
export const HP_PREFIX = `${HP_KEY}:`;
export const heatPumpKey = (pumpKey: string): string => `climate:${pumpKey}`;
/** The heat pump a tile's key names. */
export const pumpOfKey = (key: string): string => key.slice('climate:'.length);

/** The key of a room's thermostat tile, and the room it names. */
export const thermostatKey = (roomKey: string): string => `${THERMOSTAT_PREFIX}${roomKey}`;
export const roomOfKey = (key: string): string => key.slice(THERMOSTAT_PREFIX.length);
export const roomChartKey = (areaId: string): string => `${ROOM_CHART_PREFIX}${areaId}`;
/** The area a room chart's key names. */
export const areaOfChartKey = (key: string): string => key.slice(ROOM_CHART_PREFIX.length);
export const figureKey = (id: FigureId): string => `${FIGURE_PREFIX}${id}`;
/** The figure a key names, or undefined for a key that names none. */
export const figureOf = (key: string): FigureId | undefined => FIGURES.find(id => figureKey(id) === key);

/** What the bar's chips and its sub-line are worded with: the catalog, the formats and what names a room (the store carries all of them). */
export type ClimateBarDeps = {t: Translate; fmt: Formatters} & RoomNameDeps;

/**
 * The bar of the page: the Climate badge and name, the Comfort headline as its sub-line ("Bedroom is humid, 64%", or "The house is comfortable."; none when no room reads, spec 48), the chips "20.6° inside", "4.2° outside" and "2 heating" (each left out when the house has no reading for it, or nothing is heating), and the range choice.
 * The outside chip is the weather's own temperature, so the shell's weather chip is left out of the bar's end (`covers`) while this one is there.
 */
export function climateBar(inputs: ClimateInputs, deps: ClimateBarDeps): HeaderBarView {
  const {rooms, heatPumps, outside} = inputs;
  const {t, fmt} = deps;
  const line = comfortLine(inputs, deps);
  const inside = degreesOf(fmt, averageTemperature(rooms));
  const out = outside === null ? null : `${temperatureFigure(fmt, outside)}°`;
  const heating = heatingCount(rooms) + runningCount(heatPumps);
  const chips: Chip[] = [
    ...(inside === null ? [] : [{icon: 'therm' as const, text: t('climate.chip.inside', {n: inside})}]),
    ...(out === null ? [] : [{icon: 'wx' as const, text: t('climate.chip.outside', {n: out})}]),
    ...(heating > 0 ? [{icon: 'lflame' as const, text: t('climate.chip.heating', {n: heating})}] : []),
  ];
  return {
    icon: 'therm',
    color: 'var(--c-heat)',
    heading: t('climate.title'),
    ...(line === null ? {} : {sub: line}),
    chips,
    ranges: (Object.keys(RANGES) as Range[]).map(range => ({range, label: t(RANGES[range].tabKey)})),
    ...(out === null ? {} : {covers: ['weather' as const]}),
  };
}

const item = (key: string, size: Size): Item => ({key, size});

/**
 * The items of the page with nothing saved, the same for a phone, a tablet and a wide screen (a `w` and an `l` are the phone's full width): the whole house (`l`), a thermostat tile for each room (`s`), each heat pump (`w`),
 * the card that sets every room (`w`), the figures (`s`) and the history (`row`). An empty house has none: no thermostat, no house card, no history.
 */
export function climateLayout({rooms, heatPumps}: ClimateInputs): Item[] {
  const house = rooms.length > 0;
  return [
    ...(house ? [item(HOUSE_KEY, 'l')] : []),
    ...rooms.map(room => item(thermostatKey(room.key), 's')),
    ...heatPumps.map(pump => item(heatPumpKey(pump.key), 'w')),
    ...(house ? [item(ALL_KEY, 'w'), ...FIGURES.map(id => item(figureKey(id), 's'))] : []),
    ...(house || heatPumps.length ? [item(HISTORY_KEY, 'row')] : []),
  ];
}
