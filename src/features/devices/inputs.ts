// What the Devices subject places: the counted devices no other subject places, by area. Today the covers that are not a garage door or a gate
// (Security places those), the switches and helpers, the fans, the vacuums, the humidifiers, the water heaters, the valves and the timers, and the rooms of the sensors pinned in the config; each kind of spec 31 joins as its ticket lands. The calendars are
// Home's, not a room's (spec 31, "Where a tile shows"): `homeCalendars` is what the Home part reads (it words the tile itself). A purifier's fan and the
// charger's switch are their subjects' already (entity-kinds' `claimed`), so the readers never give them.
// Pattern: a pure selection over the device layer's readers (ADR 0025's shared reads), so the descriptor's `areas` and the room's element agree.
// The library reads the same house one device at a time (`countedDevice`, `devicesItemIds`) and its sensors (`librarySensors`): answered once for each state the house sends (`lastOf`), since the library asks hundreds of times.
// Must not: word anything, read the clock, or touch the DOM.
import type {PinSpec, ResolvedConfig} from '../../core/config.ts';
import type {PanelHass} from '../../core/hass.ts';
import type {Names} from '../../core/i18n/names.ts';
import type {Item} from '../../core/layout.ts';
import type {RoomItem} from '../../ui/feature.ts';
import {lastOf} from '../../core/memo.ts';
import {isHidden, registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {readCalendars, type CalendarInputs} from '../../devices/calendars.ts';
import {coversInArea, familyOf, readCovers, type CoverInputs} from '../../devices/covers.ts';
import {fansInArea, readFans, type FanInputs} from '../../devices/fans.ts';
import {humidifierIds, humidifiersInArea, readHumidifiers, type HumidifierInputs} from '../../devices/humidifiers.ts';
import {lockIds, readLocks} from '../../devices/locks.ts';
import {readSwitches, switchIds, switchesInArea, type SwitchInputs} from '../../devices/switches.ts';
import {pinAreas, pinsInArea, pinSpecOf, readPins, type PinInputs} from '../../devices/pins.ts';
import {deviceIds, readDevices, type DeviceReads} from '../../devices/reads.ts';
import {overview, type OverviewGroup} from '../../devices/overview.ts';
import {readTimers, timersInArea, type TimerInputs} from '../../devices/timers.ts';
import {readVacuums, vacuumIds, vacuumsInArea, type VacuumInputs} from '../../devices/vacuums.ts';
import {readValves, valvesInArea, type ValveInputs} from '../../devices/valves.ts';
import {readWaterHeaters, waterHeatersInArea, type WaterHeaterInputs} from '../../devices/water-heaters.ts';
import {entityKinds, type CountedEntity} from '../../providers/entity-kinds.ts';

type Reads = Pick<PanelStore, 'hass' | 'config' | 'names'>;

/** The answer before the house has been heard: one empty list, the same each time, so a reader that is asked again sees the same one. */
const NONE: readonly never[] = [];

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

const countedOf = lastOf((hass: PanelHass, config: ResolvedConfig): readonly CountedEntity[] =>
  Object.values(entityKinds(hass.states, registriesOf(hass), config)).flat(),
);
const countedById = lastOf((counted: readonly CountedEntity[]) => new Map(counted.map(entity => [entity.id, entity])));

/** Every entity that counts, of every kind, with its area: what the Devices pane lists by room and kind (spec 31). The same list for the same house. */
export const devicesCounted = ({hass, config}: Reads): readonly CountedEntity[] =>
  hass ? countedOf(hass, config) : NONE;

/** One counted entity by its id: the `device:` item of a page and the library read the house this way, one device at a time. */
export const countedDevice = (store: Reads, id: string): CountedEntity | undefined =>
  countedById(devicesCounted(store)).get(id);

const devicesOf = lastOf((hass: PanelHass, config: ResolvedConfig, names: Names): DeviceReads =>
  readDevices(hass, config, names),
);

/** What the device layer reads of the house, every kind in one read, the same for the same house: each `device:` item of a page takes its device out of it, so the house is walked once however many items there are. Undefined before the house has been heard. */
export const houseDevices = ({hass, config, names}: Reads): DeviceReads | undefined =>
  hass ? devicesOf(hass, config, names) : undefined;

/** The ids the tile of one counted device listens to (the device and what its tile reads beside it); the entity alone when the house does not count it. */
export function devicesItemIds(store: Reads, id: string): string[] {
  const reads = houseDevices(store);
  const counted = countedDevice(store, id);
  if (!reads || !counted) return [id];
  return [...new Set([id, ...deviceIds(counted.kind, reads, id)])];
}

const sensorsOf = lastOf((hass: PanelHass): readonly string[] => {
  const registries = registriesOf(hass);
  return Object.keys(hass.states).filter(id => isLibrarySensor(id, registries, hass.states));
});
const sensorSet = lastOf((sensors: readonly string[]): ReadonlySet<string> => new Set(sensors));
const pinnedSet = lastOf((config: ResolvedConfig): ReadonlySet<string> => new Set(config.pins.map(pin => pin.entity)));
const isLibrarySensor = (
  id: string,
  registries: ReturnType<typeof registriesOf>,
  states: PanelHass['states'],
): boolean =>
  /^(binary_)?sensor\./.test(id) &&
  states[id] !== undefined &&
  !isHidden(id, registries) &&
  !registries.entities?.[id]?.entity_category;

/**
 * The sensors the library offers (spec 40): every `sensor` and `binary_sensor` the house has that is not hidden, disabled (a disabled entity has no state), diagnostic or configuration, in the order of the states.
 * The same list for the same house.
 */
export const librarySensors = ({hass}: Reads): readonly string[] => (hass ? sensorsOf(hass) : NONE);

/** Whether a `sensor:` item has its sensor: one the library offers, or one the config pins (a pin the house lacks draws unavailable, as it always has). */
export const sensorShown = (store: Reads, id: string): boolean =>
  pinnedSet(store.config).has(id) || sensorSet(librarySensors(store)).has(id);

/** The sensors the config pins to Home, once each, in the config's order: the pins with no room, or a room the house does not have (a pin shows where `readPins` puts it). Home has them as items by default. */
export const homePins = ({hass, config}: Reads): string[] => [
  ...new Set(
    config.pins
      .filter(pin => pin.room === null || !hass?.areas || !Object.hasOwn(hass.areas, pin.room))
      .map(pin => pin.entity),
  ),
];

/** The pin a `sensor:` item draws: the config's for that sensor (its name and its icon), else a plain one with the house's name and the sensor's own icon. */
export const pinOf = ({config}: Reads, id: string): PinSpec => pinSpecOf(config.pins, id);

const paneIdsOf = lastOf((hass: PanelHass, config: ResolvedConfig, names: Names): readonly string[] => [
  ...new Set([
    ...countedOf(hass, config).map(({id}) => id),
    ...lockIds(readLocks(hass, config, names)),
    ...switchIds(readSwitches(hass, config, names)),
    ...vacuumIds(readVacuums(hass, config, names)),
    ...humidifierIds(readHumidifiers(hass, config, names)),
  ]),
]);

/**
 * The ids the Devices pane listens to: every counted entity, and the ones its tiles read beside it (a plug's power sensor, a lock's and a vacuum's battery,
 * a humidifier's room humidity), so a figure on a tile follows the house as it does in a room view. The same list for the same house.
 */
export const devicesPaneIds = ({hass, config, names}: Reads): readonly string[] =>
  hass ? paneIdsOf(hass, config, names) : NONE;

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

/**
 * The items of a room view's Devices part (spec 40, C12), in the order the part draws them: the covers, the switches, the fans, the vacuums, the humidifiers, the water heaters, the valves and the timers of the area as `device:` items,
 * then the sensors pinned to it as `sensor:` items; each small. The devices are the room's `devices` place (its blinds and other devices) and the sensors its `sensors`, which a room's dashboard lays out in that order (spec 44, "A room").
 */
export const devicesRoomItems = (store: Reads, areaId: string): RoomItem[] => [
  ...[
    ...roomCovers(store, areaId),
    ...roomSwitches(store, areaId),
    ...roomFans(store, areaId),
    ...roomVacuums(store, areaId),
    ...roomHumidifiers(store, areaId),
    ...roomWaterHeaters(store, areaId),
    ...roomValves(store, areaId),
    ...roomTimers(store, areaId),
  ].map(({id}) => ({key: `device:${id}`, size: 's' as const, slot: 'devices' as const})),
  ...pinsInArea(devicesPins(store), areaId).map(({id}) => ({
    key: `sensor:${id}`,
    size: 's' as const,
    slot: 'sensors' as const,
  })),
];

type Language = Pick<PanelStore, 't' | 'language'>;

// the collators of the languages the panel has been in, so that a language is one function and the memo below sees the same one
const collators = new Map<string, (a: string, b: string) => number>();
const collatorOf = (language: string) => {
  let compare = collators.get(language);
  if (!compare) collators.set(language, (compare = new Intl.Collator(language).compare));
  return compare;
};

const overviewOf = lastOf(
  (
    counted: readonly CountedEntity[],
    names: Names,
    t: PanelStore['t'],
    compare: (a: string, b: string) => number,
  ): readonly OverviewGroup[] => overview(counted, id => names.name(id), t('devices.noRoom'), compare),
);

/** The Devices pane's groups (spec 31): the rooms by name and last the devices with no room, the kinds of each in the table's order. The same groups for the same house, which the pane draws its sections from and the page lists its items from. */
export const devicesOverview = (store: Reads & Language): readonly OverviewGroup[] =>
  overviewOf(devicesCounted(store), store.names, store.t, collatorOf(store.language));

/** The prefix of a room's heading item on the Devices page (`devices.room:<area_id>`), and what stands for the group of devices with no room (an area id has no hyphen). */
export const ROOM_HEADING = 'devices.room:';
const NO_ROOM_ID = '-';
const headingKeyOf = (areaId: string | null): string => `${ROOM_HEADING}${areaId ?? NO_ROOM_ID}`;

const dashboardItemsOf = lastOf((groups: readonly OverviewGroup[]): Item[] =>
  groups.flatMap(group => [
    {key: headingKeyOf(group.areaId), size: 'row' as const},
    ...group.kinds.flatMap(({ids}) => ids.map(id => ({key: `device:${id}`, size: 's' as const}))),
  ]),
);

/** The Devices dashboard with nothing saved (spec 44): for each room (by name, the devices with no room last) its heading as a row, then its devices as small `device:` items by kind, as the pane listed them. The same list for the same house. */
export const devicesDashboardItems = (store: Reads & Language): readonly Item[] =>
  dashboardItemsOf(devicesOverview(store));

/** The group a room heading item names, or undefined when the house has no devices in that room (a heading with nothing under it is not known). */
export const roomOfHeading = (store: Reads & Language, key: string): OverviewGroup | undefined => {
  const id = key.slice(ROOM_HEADING.length);
  return devicesOverview(store).find(group => (group.areaId ?? NO_ROOM_ID) === id);
};
