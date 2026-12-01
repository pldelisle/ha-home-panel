// What the Devices subject places: the counted devices no other subject places, by area. Today the covers that are not a garage door or a gate
// (Security places those), the switches and helpers, the fans, the vacuums and the timers; each kind of spec 31 joins as its ticket lands. A purifier's fan and the
// charger's switch are their subjects' already (entity-kinds' `claimed`), so the readers never give them.
// Pattern: a pure selection over the device layer's readers (ADR 0025's shared reads), so the descriptor's `areas` and the room's element agree.
// Must not: word anything, read the clock, or touch the DOM.
import type {PanelStore} from '../../core/store.ts';
import {coversInArea, familyOf, readCovers, type CoverInputs} from '../../devices/covers.ts';
import {fansInArea, readFans, type FanInputs} from '../../devices/fans.ts';
import {readSwitches, switchesInArea, type SwitchInputs} from '../../devices/switches.ts';
import {readTimers, timersInArea, type TimerInputs} from '../../devices/timers.ts';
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

/** The areas the subject has a tile in, once each, in the order the devices come: covers, then switches, fans, vacuums and timers. */
export const devicesAreas = (store: Reads): string[] => [
  ...new Set(
    [
      ...devicesCovers(store),
      ...devicesSwitches(store),
      ...devicesFans(store),
      ...devicesVacuums(store),
      ...devicesTimers(store),
    ].flatMap(device => (device.areaId ? [device.areaId] : [])),
  ),
];
