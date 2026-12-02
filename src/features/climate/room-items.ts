// climateRoomAreas, climateItemsIn, climateChip, climateCapsule: the Climate tab's thermostats cut to one area, for a room view (ADR 0039).
// Pattern: pure functions over what the tab already reads (`readClimate`) and words (`climateItems`): a room view filters the tab's own items by the area of
// each thermostat (`areaOf`, the entity's area else its device's), so a tile is worded once, by one function, whichever screen draws it.
// Must not: read an entity or the DOM, word a string of its own (`climateItems` and the formatters do), or name the heat pump: the tab's house and heat pump
// items belong to no room.
import type {ResolvedConfig} from '../../core/config.ts';
import type {Registries} from '../../core/hass.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import {areaOf} from '../../core/registry.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {OFF_AT_OR_BELOW, type RoomPower} from '../../providers/power.ts';
import type {RoomCapsuleFact, RoomItem} from '../../ui/feature.ts';
import {roomChartKey, thermostatKey} from './dashboard.ts';
import type {ClimateInputs} from './inputs.ts';
import {averageTemperature, climateItems, degreesOf, type ClimateItem, type ClimateItemsDeps} from './items.ts';

/** The areas the configured thermostats sit in, each once, in the config's order; a thermostat with no area is in no room. */
export function climateRoomAreas({rooms}: Pick<ResolvedConfig, 'rooms'>, registries: Registries): string[] {
  const areas = rooms.map(({climate}) => areaOf(climate, registries));
  return [...new Set(areas.filter(Boolean))];
}

/** The rooms of the Climate tab whose thermostat is in the area. */
const roomsIn = (rooms: readonly RoomPower[], areaId: string, registries: Registries): RoomPower[] =>
  rooms.filter(({climate}) => areaOf(climate, registries) === areaId);

/** The tab's items for the thermostats in the area, in the tab's order: no house item and no heat pump. */
export function climateItemsIn(
  inputs: ClimateInputs,
  areaId: string,
  registries: Registries,
  deps: ClimateItemsDeps,
): ClimateItem[] {
  const keys = new Set(roomsIn(inputs.rooms, areaId, registries).map(({key}) => key));
  return climateItems(inputs, deps).filter(({id}) => keys.has(id));
}

/** The keys of the thermostats in the area, in the tab's order: the rooms of the Climate tab that sit there. */
export const climateKeysIn = (inputs: ClimateInputs, areaId: string, registries: Registries): string[] =>
  roomsIn(inputs.rooms, areaId, registries).map(({key}) => key);

/**
 * The items of a room's dashboard that are Climate's (spec 44, "A room"): a thermostat tile (`w`) for each thermostat in the area and the room's temperature chart card (`w`, its 24 h), none for a room with no thermostat.
 * The thermostat takes the room's `climate` place and the chart the last, whatever else the room has.
 */
export function climateRoomItems(inputs: ClimateInputs, areaId: string, registries: Registries): RoomItem[] {
  const keys = climateKeysIn(inputs, areaId, registries);
  if (!keys.length) return [];
  return [
    ...keys.map(key => ({key: thermostatKey(key), size: 'w' as const, slot: 'climate' as const})),
    {key: roomChartKey(areaId), size: 'w' as const, slot: 'chart' as const},
  ];
}

/** The room's temperature for its header ("21.5°"): the mean of its thermostats' readings, null when none reads. */
export const climateChip = (
  inputs: ClimateInputs,
  areaId: string,
  registries: Registries,
  fmt: Formatters,
): string | null => degreesOf(fmt, averageTemperature(roomsIn(inputs.rooms, areaId, registries)));

/**
 * The room card's heating capsule: "Heating to 21°" while a thermostat of the area heats, "Holding 21°" while one holds a setpoint above the frost guard without
 * heating (the tab's own word), and none for a room with no thermostat, an unreachable one or one that is off.
 */
export function climateCapsule(
  inputs: ClimateInputs,
  areaId: string,
  registries: Registries,
  {t, fmt}: {t: Translate; fmt: Formatters},
): RoomCapsuleFact | null {
  const rooms = roomsIn(inputs.rooms, areaId, registries).filter(room => room.available);
  const heating = rooms.find(room => room.heating);
  if (heating)
    return {
      kind: 'heating',
      label:
        heating.setpoint === null
          ? t('home.room.heatingNow')
          : t('home.room.heating', {n: fmt.number(heating.setpoint, 2)}),
    };
  const holding = rooms.find(room => room.setpoint !== null && room.setpoint > OFF_AT_OR_BELOW);
  return holding
    ? {kind: 'heating', label: t('climate.holding', {n: fmt.number(holding.setpoint as number, 2)})}
    : null;
}
