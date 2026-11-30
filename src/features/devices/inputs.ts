// What the Devices subject places: the counted devices no other subject places, by area. Today the covers that are not a garage door or a gate
// (Security places those); each kind of spec 31 joins as its ticket lands.
// Pattern: a pure selection over the device layer's readers (ADR 0025's shared reads), so the descriptor's `areas` and the room's element agree.
// Must not: word anything, read the clock, or touch the DOM.
import type {PanelStore} from '../../core/store.ts';
import {coversInArea, familyOf, readCovers, type CoverInputs} from '../../devices/covers.ts';

/** The covers the Devices subject places: every cover but a garage door or a gate. */
export function devicesCovers({hass, config, names}: Pick<PanelStore, 'hass' | 'config' | 'names'>): CoverInputs[] {
  if (!hass) return [];
  return readCovers(hass, config, names).filter(cover => familyOf(cover.deviceClass) !== 'gated');
}

/** Those of one area. */
export const roomCovers = (store: Pick<PanelStore, 'hass' | 'config' | 'names'>, areaId: string): CoverInputs[] =>
  coversInArea(devicesCovers(store), areaId);

/** The areas the subject has a tile in, once each, in the order the devices come. */
export const devicesAreas = (store: Pick<PanelStore, 'hass' | 'config' | 'names'>): string[] => [
  ...new Set(devicesCovers(store).flatMap(cover => (cover.areaId ? [cover.areaId] : []))),
];
