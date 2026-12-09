// What the "Open" button of the connection map's strip asks the shell for (spec 54, ticket 3): the sheet a device has elsewhere in the panel, found from the entities it has.
// Pattern: a decision table over the registries (the shape of `linkOf`), pure; the answer is data, the sheet event is the element's. A feature never imports another, so the ids of the sheets Lights and Security own
// are written here as the strings the sheet host knows them by (`lights.history`, `security.history`, as the smart stack names Security's), and the devices' own sheets come from `src/devices/sheets.ts`, which every feature may import.
// Source: each sheet's own request (`{unit}` for a lamp's history, `{id}` for a device's or a sensor's), as their `sheets.ts` documents it.
// Must not: import Lit, the DOM, the shell or another feature, read the clock, send the event, or offer a sheet for a device the panel has none for (the strip then has no Open button).
import type {HassEntities, Registries} from '../../../core/hass.ts';
import type {MessageKey} from '../../../core/i18n/en.ts';
import {
  COVER_SHEET,
  FAN_SHEET,
  HUMIDIFIER_SHEET,
  LOCK_SHEET,
  VACUUM_SHEET,
  VALVE_SHEET,
  WATER_HEATER_SHEET,
} from '../../../devices/sheets.ts';
import type {UnifiKind} from '../../../providers/unifi-network.ts';
import {AP_SHEET, SWITCH_SHEET} from '../sheets.ts';

/** A lamp's history, which Lights draws over every tab: its request says which lamp (`{unit: <light entity id>}`). */
const LAMP_HISTORY_SHEET = 'lights.history';
/** A door, window or motion sensor's history, which Security draws over every tab: its request says which sensor (`{id}`). */
const SENSOR_HISTORY_SHEET = 'security.history';

/** The sensors Security keeps a history of: by their device class. */
const SECURITY_CLASSES: ReadonlySet<string> = new Set([
  'door',
  'window',
  'opening',
  'garage_door',
  'motion',
  'occupancy',
  'moisture',
]);

/** What the button asks the shell for: the sheet's id, what it is asked to show, and the catalog key of the button's words. */
export interface OpenRequest {
  sheet: string;
  detail: Record<string, string>;
  label: MessageKey;
}

/** Most specific first: the first domain of this table a device has an entity of is the one its button opens. */
const DOMAINS: readonly [string, (id: string) => OpenRequest][] = [
  ['light', id => ({sheet: LAMP_HISTORY_SHEET, detail: {unit: id}, label: 'network.connections.open.light'})],
  ['lock', id => ({sheet: LOCK_SHEET, detail: {id}, label: 'network.connections.open.lock'})],
  ['cover', id => ({sheet: COVER_SHEET, detail: {id}, label: 'network.connections.open.cover'})],
  ['fan', id => ({sheet: FAN_SHEET, detail: {id}, label: 'network.connections.open.fan'})],
  ['vacuum', id => ({sheet: VACUUM_SHEET, detail: {id}, label: 'network.connections.open.vacuum'})],
  ['humidifier', id => ({sheet: HUMIDIFIER_SHEET, detail: {id}, label: 'network.connections.open.device'})],
  ['water_heater', id => ({sheet: WATER_HEATER_SHEET, detail: {id}, label: 'network.connections.open.device'})],
  ['valve', id => ({sheet: VALVE_SHEET, detail: {id}, label: 'network.connections.open.device'})],
];

/** The equipment's own sheets: an access point's, and the ports of a gateway or a switch. */
const EQUIPMENT_SHEETS: Record<UnifiKind, [string, MessageKey]> = {
  ap: [AP_SHEET, 'network.connections.open.device'],
  gateway: [SWITCH_SHEET, 'network.connections.open.device'],
  switch: [SWITCH_SHEET, 'network.connections.open.device'],
};

/** The sheet a device has elsewhere in the panel, or null when it has none: a piece of the equipment opens its own, any other device the sheet of its first entity the panel draws one for. */
export function openOf(
  deviceId: string,
  equipment: UnifiKind | undefined,
  registries: Registries,
  states: HassEntities,
): OpenRequest | null {
  if (equipment) {
    const [sheet, label] = EQUIPMENT_SHEETS[equipment];
    return {sheet, detail: {key: deviceId}, label};
  }
  const ids = Object.values(registries.entities ?? {})
    .filter(entity => entity.device_id === deviceId && !entity.disabled_by && !entity.hidden)
    .map(entity => entity.entity_id);
  for (const [domain, request] of DOMAINS) {
    const id = ids.find(candidate => candidate.startsWith(`${domain}.`));
    if (id) return request(id);
  }
  const sensor = ids.find(id => {
    const deviceClass = states[id]?.attributes.device_class;
    return id.startsWith('binary_sensor.') && typeof deviceClass === 'string' && SECURITY_CLASSES.has(deviceClass);
  });
  return sensor ? {sheet: SENSOR_HISTORY_SHEET, detail: {id: sensor}, label: 'network.connections.open.sensor'} : null;
}
