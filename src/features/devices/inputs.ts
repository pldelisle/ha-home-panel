// What the Devices subject places: the counted devices no other subject places, by area. Today the covers that are not a garage door or a gate
// (Security places those), the switches and helpers, the fans and the vacuums; each kind of spec 31 joins as its ticket lands. The calendars are
// Home's, not a room's (spec 31, "Where a tile shows"): `homeCalendarTile` is what the Home part reads. A purifier's fan and the
// charger's switch are their subjects' already (entity-kinds' `claimed`), so the readers never give them.
// Pattern: a pure selection over the device layer's readers (ADR 0025's shared reads), so the descriptor's `areas` and the room's element agree.
// Must not: word anything, read the clock, or touch the DOM.
import type {PanelStore} from '../../core/store.ts';
import {calendarTile, readCalendars, readToday, type CalendarInputs} from '../../devices/calendars.ts';
import {coversInArea, familyOf, readCovers, type CoverInputs} from '../../devices/covers.ts';
import {fansInArea, readFans, type FanInputs} from '../../devices/fans.ts';
import {readSwitches, switchesInArea, type SwitchInputs} from '../../devices/switches.ts';
import {readVacuums, vacuumsInArea, type VacuumInputs} from '../../devices/vacuums.ts';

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

/** Those of one area. */
export const roomCovers = (store: Reads, areaId: string): CoverInputs[] => coversInArea(devicesCovers(store), areaId);
export const roomSwitches = (store: Reads, areaId: string): SwitchInputs[] =>
  switchesInArea(devicesSwitches(store), areaId);
export const roomFans = (store: Reads, areaId: string): FanInputs[] => fansInArea(devicesFans(store), areaId);
export const roomVacuums = (store: Reads, areaId: string): VacuumInputs[] =>
  vacuumsInArea(devicesVacuums(store), areaId);

/** The areas the subject has a tile in, once each, in the order the devices come: covers, then switches, fans and vacuums. */
export const devicesAreas = (store: Reads): string[] => [
  ...new Set(
    [...devicesCovers(store), ...devicesSwitches(store), ...devicesFans(store), ...devicesVacuums(store)].flatMap(
      device => (device.areaId ? [device.areaId] : []),
    ),
  ),
];

/** The calendars Home's tile and the agenda sheet read: every one entity-kinds counts (the smart stack reads the same calendars' today, through the same provider). */
export const homeCalendars = ({hass, config, names}: Reads): CalendarInputs[] =>
  hass ? readCalendars(hass, config, names) : [];

/** Home's calendar tile at `now`: today's next event and the count after it, or null when the house has no calendar that counts. */
export function homeCalendarTile(store: Pick<PanelStore, 'hass' | 'config' | 'names' | 't' | 'fmt'>, now: number) {
  const {hass, fmt, t} = store;
  const calendars = homeCalendars(store);
  return hass ? calendarTile(calendars, readToday(hass, calendars, now, fmt), now, fmt, t) : null;
}
