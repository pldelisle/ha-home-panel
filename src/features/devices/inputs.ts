// What the Devices subject places: the counted devices no other subject places, by area. Today the covers that are not a garage door or a gate
// (Security places those), the switches and helpers, the fans, the vacuums, the humidifiers, the water heaters, the valves and the timers, and the rooms of the sensors pinned in the config; each kind of spec 31 joins as its ticket lands. The calendars are
// Home's, not a room's (spec 31, "Where a tile shows"): `homeCalendars` is what the Home part reads (it words the tile itself). A purifier's fan and the
// charger's switch are their subjects' already (entity-kinds' `claimed`), so the readers never give them.
// Pattern: a pure selection over the device layer's readers (ADR 0025's shared reads), so the descriptor's `areas` and the room's element agree.
// Must not: word anything, read the clock, or touch the DOM.
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {readCalendars, type CalendarInputs} from '../../devices/calendars.ts';
import {coversInArea, familyOf, readCovers, type CoverInputs} from '../../devices/covers.ts';
import {fansInArea, readFans, type FanInputs} from '../../devices/fans.ts';
import {humidifierIds, humidifiersInArea, readHumidifiers, type HumidifierInputs} from '../../devices/humidifiers.ts';
import {lockIds, readLocks} from '../../devices/locks.ts';
import {readSwitches, switchIds, switchesInArea, type SwitchInputs} from '../../devices/switches.ts';
import {pinAreas, readPins, type PinInputs} from '../../devices/pins.ts';
import {readTimers, timersInArea, type TimerInputs} from '../../devices/timers.ts';
import {readVacuums, vacuumIds, vacuumsInArea, type VacuumInputs} from '../../devices/vacuums.ts';
import {readValves, valvesInArea, type ValveInputs} from '../../devices/valves.ts';
import {readWaterHeaters, waterHeatersInArea, type WaterHeaterInputs} from '../../devices/water-heaters.ts';
import {entityKinds, type CountedEntity} from '../../providers/entity-kinds.ts';

type Reads = Pick<PanelStore, 'hass' | 'config' | 'names'>;

/** The covers the Devices subject places: every cover but a garage door or a gate. */
export function devicesCovers({hass, config, names}: Reads): CoverInputs[] {
  if (!hass) return [];
  return readCovers(hass, config, names).filter(cover => familyOf(cover.deviceClass) !== 'gated');
}

/** The switches and on-off helpers the subject places: every one entity-kinds counts. */
export const devicesSwitches = ({hass, config, names}: Reads): SwitchInputs[] =>
  hass ? readSwitches(hass, config, names) : [];

/** The fans the subject places: every one entity-kinds counts. */
export const devicesFans = ({hass, config, names}: Reads): FanInputs[] => (hass ? readFans(hass, config, names) : []);

/** The robot vacuums the subject places: every one entity-kinds counts. */
export const devicesVacuums = ({hass, config, names}: Reads): VacuumInputs[] =>
  hass ? readVacuums(hass, config, names) : [];

/** Every pinned sensor, with the room it shows in: a pin claims nothing, so a sensor a subject also shows is shown twice, by choice (spec 31). */
export const devicesPins = ({hass, config, names}: Reads): PinInputs[] => (hass ? readPins(hass, config, names) : []);
/** The humidifiers and dehumidifiers the subject places: every one entity-kinds counts. */
export const devicesHumidifiers = ({hass, config, names}: Reads): HumidifierInputs[] =>
  hass ? readHumidifiers(hass, config, names) : [];

/** The water heaters the subject places: every `water_heater` entity entity-kinds counts (Energy's water-heater power sensor is not one). */
export const devicesWaterHeaters = ({hass, config, names}: Reads): WaterHeaterInputs[] =>
  hass ? readWaterHeaters(hass, config, names) : [];

/** The valves the subject places: every one entity-kinds counts. */
export const devicesValves = ({hass, config, names}: Reads): ValveInputs[] =>
  hass ? readValves(hass, config, names) : [];
/** The timers the subject places: every one entity-kinds counts. */
export const devicesTimers = ({hass, config, names}: Reads): TimerInputs[] =>
  hass ? readTimers(hass, config, names) : [];

/** Those of one area. */
export const roomCovers = (store: Reads, areaId: string): CoverInputs[] => coversInArea(devicesCovers(store), areaId);
export const roomSwitches = (store: Reads, areaId: string): SwitchInputs[] =>
  switchesInArea(devicesSwitches(store), areaId);
export const roomFans = (store: Reads, areaId: string): FanInputs[] => fansInArea(devicesFans(store), areaId);
export const roomVacuums = (store: Reads, areaId: string): VacuumInputs[] =>
  vacuumsInArea(devicesVacuums(store), areaId);
export const roomTimers = (store: Reads, areaId: string): TimerInputs[] => timersInArea(devicesTimers(store), areaId);

export const roomHumidifiers = (store: Reads, areaId: string): HumidifierInputs[] =>
  humidifiersInArea(devicesHumidifiers(store), areaId);
export const roomWaterHeaters = (store: Reads, areaId: string): WaterHeaterInputs[] =>
  waterHeatersInArea(devicesWaterHeaters(store), areaId);
export const roomValves = (store: Reads, areaId: string): ValveInputs[] => valvesInArea(devicesValves(store), areaId);

/** The areas the subject has a tile in, once each, in the order the devices come: covers, then switches, fans, vacuums, humidifiers, water heaters, valves, timers and the pinned sensors. */
export const devicesAreas = (store: Reads): string[] => [
  ...new Set([
    ...[
      ...devicesCovers(store),
      ...devicesSwitches(store),
      ...devicesFans(store),
      ...devicesVacuums(store),
      ...devicesHumidifiers(store),
      ...devicesWaterHeaters(store),
      ...devicesValves(store),
      ...devicesTimers(store),
    ].flatMap(device => (device.areaId ? [device.areaId] : [])),
    ...pinAreas(devicesPins(store)),
  ]),
];

/** The calendars Home's tile and the agenda sheet read: every one entity-kinds counts (the smart stack reads the same calendars' today, through the same provider). */
export const homeCalendars = ({hass, config, names}: Reads): CalendarInputs[] =>
  hass ? readCalendars(hass, config, names) : [];

/** Every entity that counts, of every kind, with its area: what the Devices pane lists by room and kind (spec 31). */
export const devicesCounted = ({hass, config}: Reads): CountedEntity[] =>
  hass ? Object.values(entityKinds(hass.states, registriesOf(hass), config)).flat() : [];

/**
 * The ids the Devices pane listens to: every counted entity, and the ones its tiles read beside it (a plug's power sensor, a lock's and a vacuum's battery,
 * a humidifier's room humidity), so a figure on a tile follows the house as it does in a room view.
 */
export const devicesPaneIds = (store: Reads): string[] => {
  const {hass, config, names} = store;
  if (!hass) return [];
  return [
    ...new Set([
      ...devicesCounted(store).map(({id}) => id),
      ...lockIds(readLocks(hass, config, names)),
      ...switchIds(readSwitches(hass, config, names)),
      ...vacuumIds(readVacuums(hass, config, names)),
      ...humidifierIds(readHumidifiers(hass, config, names)),
    ]),
  ];
};

/**
 * Whether some device has no other home: one the subject places in a room, with no area to place it in. The tab shows only then (spec 31): a locked door, an alarm, a leak sensor,
 * a calendar, a to-do list or a battery is in Security or on Home, and a device with an area is in its room, so a house whose every device has one never sees it; the bare house has none.
 */
export const devicesHomeless = (store: Reads): boolean =>
  [
    ...devicesCovers(store),
    ...devicesSwitches(store),
    ...devicesFans(store),
    ...devicesVacuums(store),
    ...devicesHumidifiers(store),
    ...devicesWaterHeaters(store),
    ...devicesValves(store),
    ...devicesTimers(store),
  ].some(device => device.areaId === null);
