// climateItems: the climate list's items, the house, each room and the heat pump, with their status words, figures and tones.
// Pattern: a pure function at the language seam (ADR 0013), a humble object's other half (Meszaros, Fowler): inputs in, the strings
// the list and the phone's tiles place out, every word through `deps.t`; the legacy `climItems()`'s rules.
// Must not: import Lit or the DOM, read state or the clock, or hold a word a person reads (a catalog key says it).
import {withSuffix} from '../../core/figures.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import {power, temperatureFigure, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {heatPumpName} from '../../core/i18n/heat-pump-name.ts';
import {roomName, type RoomNameDeps} from '../../core/i18n/room-name.ts';
import type {HeatPumpInputs} from '../../providers/heat-pump.ts';
import type {TileMark} from '../../ui/device-tile-view.ts';
import type {IconName} from '../../ui/icons.ts';
import {bareReading, type Reading} from '../../ui/reading.ts';
import {OFF_AT_OR_BELOW, onCoolingSide, type RoomPower} from '../../providers/power.ts';
import {settingWord} from './setting-words.ts';
import type {ClimateInputs} from './inputs.ts';
import {climateMarks, type MarkId} from './marks.ts';
import type {RoomNote} from './notes.ts';

/** The heat pump's actions, and the modes that stand in for a missing action, that the catalog words, by what Home Assistant says; any other is shown as it says it. */
const ACTION_WORDS: ReadonlyMap<string, MessageKey> = new Map([
  ['heating', 'climate.action.heating'],
  ['cooling', 'climate.action.cooling'],
  ['idle', 'climate.action.idle'],
  ['heat', 'climate.action.heat'],
  ['cool', 'climate.action.cool'],
  ['auto', 'climate.action.auto'],
  ['dry', 'climate.action.dry'],
  ['fan', 'climate.action.fan'],
]);

/** `on` for what is heating, `bad` for what is offline or unavailable. */
export type Tone = '' | 'on' | 'bad';

/**
 * What a thermostat or the heat pump is set to, for the tile that shows it and sets it: the entity a command names, the setpoint and the ends and step it moves in and, for a unit that
 * offers more than one mode (the heat pump), its modes. Whether it is off is the tile's to say (`climateTileModel`), since a held mode or setpoint changes it. Absent from the house,
 * from a unit that cannot be reached and from a thermostat that reports no setpoint.
 */
export interface ClimateTarget {
  kind: 'room' | 'hp';
  /** The entity a command names (`climate.office`), which the overlay's keys are by; not the item's `id`, which is the room's key. */
  entity: string;
  /** The setpoint as the unit says it; null in a mode that has none (the heat pump's `fan_only` and `dry`) or when it says none. */
  value: number | null;
  min: number;
  max: number;
  step: number;
  /** The heat pump's mode, and the ones it offers when it offers more than one: what the tile's mode choice shows. */
  mode?: string;
  modes?: {value: string; label: string}[];
}

export interface ClimateItem extends Pick<Reading, 'value' | 'missing'> {
  /** `house`, a heat pump's key (`hp`, `hp:<entity>`), or the room's key. */
  id: string;
  /** The item is a heat pump: its tile draws one. Absent for the house and a room. */
  heatPump?: true;
  /** The glyph's name: the room's own, `house` for the whole house, `fan` for the heat pump. */
  icon: IconName;
  name: string;
  sub: string;
  tone: Tone;
  /** A thermostat or the heat pump that is on, heating or not (any mode but off): its tile and its row stand out; null for the whole house, which is neither. */
  active: boolean | null;
  /** A room whose thermostat offers `cool` or `heat_cool`: it drives a central system (what its tile is drawn as); absent for the house and the heat pump. */
  central?: boolean;
  /** The heat pump, or a room on central heating, is on the cooling side (`onCoolingSide`: cooling, or in `cool` mode even while idle): its tile is blue, not warm. Absent otherwise. */
  cool?: true;
  /** The heat pump, or a room on central heating, is cooling now (its action says `cooling`): its tile is lit, as heating lights it. Absent otherwise. */
  cooling?: true;
  /** What the unit is set to; absent where the tile has no setpoint to show or set. */
  target?: ClimateTarget;
  /** A room's temperature sensor, which a long press on its tile asks about (spec 36); absent for the house and the heat pump. */
  askEntity?: string;
  /** Yesterday's anomaly note of a room (spec 37), "1.8° colder than usual yesterday."; absent on a usual day, and for the house and the heat pump. */
  note?: string;
  /** A room's marks on Climate's page (spec 48): Warmest, Coolest, Most humid, Driest, and a low battery in the warning ink; absent where nothing asks for them, or none applies. */
  marks?: readonly TileMark[];
  /** A room's humidity under its figure ("38%"); absent where nothing asks for it, and without a humidity. */
  line?: string;
}

/** The words, the figures and the names an item is written with. */
export interface ClimateItemsDeps extends RoomNameDeps {
  fmt: Formatters;
  /** The rooms' anomaly notes by the room's key (`ClimateNotes`); none before they load, or where nothing asks them. */
  notes?: ReadonlyMap<string, RoomNote>;
  /** Climate's page (spec 48): the rooms' marks and their humidity line. */
  marks?: true;
}

/** A room's anomaly note as the household reads it: the degrees to a decimal, colder or warmer. */
export const roomNoteText = ({difference}: RoomNote, {t, fmt}: Pick<ClimateItemsDeps, 't' | 'fmt'>): string =>
  t(difference < 0 ? 'climate.note.colder' : 'climate.note.warmer', {n: fmt.fixed(Math.abs(difference), 1)});

/** What Home Assistant says the heat pump is doing, as the catalog words it, else as it says it. */
export function actionWord(said: string, t: Translate): string {
  const word = ACTION_WORDS.get(said);
  return word ? t(word) : said;
}

/** The mean of the rooms that read a temperature; null when none does. */
export function averageTemperature(rooms: readonly RoomPower[]): number | null {
  const temperatures = rooms.flatMap(room => (room.temperature === null ? [] : [room.temperature]));
  return temperatures.length ? temperatures.reduce((sum, v) => sum + v, 0) / temperatures.length : null;
}

/** How many rooms are heating. */
export const heatingCount = (rooms: readonly RoomPower[]): number => rooms.filter(room => room.heating).length;

/** How many heat pumps are heating or cooling. */
export const runningCount = (pumps: readonly HeatPumpInputs[]): number => pumps.filter(pump => pump.on).length;

/** A room's status line, the legacy `climItems()`'s order of questions: unavailable, heating, holding a setpoint above the frost guard, else off. */
function roomStatus(room: RoomPower, {t, fmt}: ClimateItemsDeps): string {
  if (!room.available) return t('climate.unavailable');
  if (room.heating) return t('climate.heatingKw', {power: power(fmt, (room.power ?? 0) * 1000)});
  if (room.setpoint !== null && room.setpoint > OFF_AT_OR_BELOW)
    return t('climate.holding', {n: fmt.number(room.setpoint, 2)});
  return t('climate.off');
}

/** A thermostat is on when it heats or holds a setpoint above the frost guard: the status line's own rule, so a tile that says Off is never lit. */
const roomIsOn = (room: RoomPower): boolean =>
  room.available && (room.heating || (room.setpoint !== null && room.setpoint > OFF_AT_OR_BELOW));

/** The heat pump's status line: not found, offline, off, else its action, to its setpoint when it has one; `brand` is the maker's name, else the catalog's word. */
function heatPumpStatus(heatPump: HeatPumpInputs, brand: string, {t, fmt}: ClimateItemsDeps): string {
  if (!heatPump.present) return t('climate.notFound');
  if (!heatPump.available) return t('climate.hpOffline', {brand});
  if (heatPump.mode === 'off') return t('climate.hpOff', {brand});
  const action = actionWord(heatPump.action || heatPump.mode, t);
  if (heatPump.target === null) return t('climate.hpAction', {brand, action});
  return t('climate.hpActionTo', {brand, action, n: fmt.number(heatPump.target, 2)});
}

/** A temperature to a tenth with its degree sign, for an item or a tile that writes the sign in its figure; null for no reading. */
export const degreesOf = (fmt: Formatters, n: number | null): string | null =>
  withSuffix(temperatureFigure(fmt, n), '°');

/** A room's setpoint to the tile: its thermostat's, between its own ends; none for a thermostat that cannot be reached or says none. */
function roomTarget(room: RoomPower): ClimateTarget | undefined {
  if (!room.available || room.setpoint === null) return undefined;
  return {
    kind: 'room',
    entity: room.climate,
    value: room.setpoint,
    min: room.minTemp,
    max: room.maxTemp,
    step: room.step,
  };
}

/** The heat pump's target to the tile: its setpoint, and its modes when it offers more than one. */
function heatPumpTarget(heatPump: HeatPumpInputs, t: Translate): ClimateTarget | undefined {
  if (!heatPump.present || !heatPump.available) return undefined;
  return {
    kind: 'hp',
    entity: heatPump.id,
    value: heatPump.target,
    min: heatPump.minTemp,
    max: heatPump.maxTemp,
    step: heatPump.step,
    mode: heatPump.mode,
    modes: heatPump.modes.length > 1 ? heatPump.modes.map(value => ({value, label: settingWord(value, t)})) : undefined,
  };
}

const MARK_WORDS: Record<MarkId, MessageKey> = {
  battery: 'climate.mark.battery',
  warmest: 'climate.warmest',
  coolest: 'climate.coolest',
  humid: 'climate.mark.humid',
  dry: 'climate.mark.dry',
};

/** A room's humidity as the tile's small line: "38%"; none without a humidity. */
function airLine(humidity: number | null, {t, fmt}: ClimateItemsDeps) {
  if (humidity === null) return undefined;
  return t('climate.percent', {n: fmt.integer(Math.round(humidity))});
}

/** The items in list order: the whole house, each room, then each heat pump. */
export function climateItems(inputs: ClimateInputs, deps: ClimateItemsDeps): ClimateItem[] {
  const {rooms, heatPumps, readings} = inputs;
  const {t, fmt} = deps;
  const marks = deps.marks ? climateMarks(inputs) : undefined;
  const average = averageTemperature(rooms);
  const heating = heatingCount(rooms);
  const running = runningCount(heatPumps);
  return [
    {
      id: 'house',
      icon: 'house',
      name: t('climate.wholeHouse'),
      sub: running
        ? t('climate.heatPumpPlusRooms', {pumps: running, n: heating})
        : t('climate.roomsHeating', {n: heating}),
      ...bareReading(t, degreesOf(fmt, average)),
      tone: heating || running ? 'on' : '',
      active: null,
    },
    ...rooms.map((room): ClimateItem => {
      const note = deps.notes?.get(room.key);
      const reading = readings.get(room.key);
      const words = (marks?.get(room.key) ?? []).map((mark): TileMark => ({
        text: t(MARK_WORDS[mark], mark === 'battery' ? {n: fmt.integer(Math.round(reading!.battery!))} : undefined),
        ...(mark === 'battery' ? {tone: 'warn' as const} : {}),
      }));
      const line = marks ? airLine(reading?.humidity ?? null, deps) : undefined;
      return {
        id: room.key,
        icon: room.icon,
        name: roomName(room, deps),
        sub: roomStatus(room, deps),
        ...bareReading(t, degreesOf(fmt, room.temperature)),
        tone: room.heating ? 'on' : !room.available ? 'bad' : '',
        active: roomIsOn(room),
        central: room.central,
        cool: room.central && room.cool ? true : undefined,
        cooling: room.central && room.cooling ? true : undefined,
        target: roomTarget(room),
        askEntity: room.temp,
        ...(note ? {note: roomNoteText(note, deps)} : {}),
        ...(words.length ? {marks: words} : {}),
        ...(line === undefined ? {} : {line}),
      };
    }),
    ...heatPumps.map((heatPump): ClimateItem => ({
      id: heatPump.key,
      heatPump: true,
      icon: 'fan',
      name: heatPumpName(heatPump, heatPumps, deps),
      sub: heatPumpStatus(heatPump, heatPump.brand ?? t('climate.heatPump'), deps),
      ...bareReading(t, heatPump.available ? degreesOf(fmt, heatPump.temperature) : null),
      tone: !heatPump.available ? 'bad' : heatPump.on ? 'on' : '',
      active: heatPump.present && heatPump.available && heatPump.mode !== 'off',
      cool: heatPump.available && onCoolingSide(heatPump.action, heatPump.mode) ? true : undefined,
      cooling: heatPump.available && heatPump.action === 'cooling' ? true : undefined,
      target: heatPumpTarget(heatPump, t),
    })),
  ];
}
