// liveIds: the entity ids the header's Status checks and live activities read, so the store tells the pill (#256) only when one changes.
// Pattern: the union of what `readLive` reads (the config's integration sensors, each room's three, the car's entities, each door and
// motion sensor and its battery, each alarm panel and leak sensor, the home health bridge's four scope sensors and its issues sensor, the UniFi equipment's `device_state` sensors (no trackers or ports), Home Assistant's own updates and the backup's four sensors (spec 49), and every light, which the Lights tab's tiles are made of) with no id twice, after the store's per-element subscription (ADR 0012).
// Must not: read a state's value or the clock, import a feature or the shell, or name an entity id (the providers and the house do).
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {withSensitive} from '../../providers/entity-kinds.ts';
import {alarmIds, readAlarms} from '../../devices/alarms.ts';
import {leakIds, readLeaks} from '../../devices/leaks.ts';
import {doorMotionSensors} from '../../providers/door-motion.ts';
import {carEntityIds, findCar} from '../../providers/fordpass.ts';
import {healthIds} from '../../providers/home-health.ts';
import {upkeepIds} from '../../providers/upkeep.ts';
import {unifiDeviceStateIds} from '../../providers/unifi-network.ts';

/** The sensors of the integrations the header reads, by config key: the flow, Hilo, Hydro-Québec, the heat pump, the warnings, the Wallbox, the monitoring. */
const CONFIG_KEYS = [
  'grid',
  'gridLive',
  'whP',
  'whT',
  'evP',
  'rate',
  'rateLow',
  'rateMed',
  'rateReward',
  'defi',
  'gateway',
  'hq',
  'hqPeak',
  'hqUpcoming',
  'warnings',
  'wbStatus',
  'wbAmps',
  'wbPause',
  'wbLock',
  'wbPrice',
  'infraAlerts',
  'securityDigest',
] as const;

/** The home health bridge's sensors the checks read: the four areas' scope sensors and the issues sensor (the internet's own sensors are the Network page's). */
const HEALTH_KEYS = [
  'home_health_internet',
  'home_health_dns',
  'home_health_pihole',
  'home_health_unifi',
  'home_health_issues',
] as const;

/** The ids of the bridge's sensors the checks read, whatever the house renamed them to. */
export function healthSensorIds(config: Pick<PanelStore['config'], 'entities'>): string[] {
  const ids = healthIds(config);
  return HEALTH_KEYS.map(key => ids[key]);
}

/** The ids the Status checks and the activities read; none before Home Assistant's first states. */
export function liveIds({hass, config, names}: Pick<PanelStore, 'hass' | 'config' | 'names'>): string[] {
  if (!hass) return [];
  const car = findCar(hass.states);
  const registries = registriesOf(hass);
  const ids = [
    ...CONFIG_KEYS.map(key => config.entities[key]),
    ...config.heatPumps.map(pump => pump.climate),
    ...config.rooms.flatMap(room => [room.climate, room.power, room.temp]),
    ...(car ? carEntityIds(car) : []),
    ...doorMotionSensors(hass.states, registries, names).flatMap(sensor => [sensor.id, sensor.batteryId]),
    ...alarmIds(readAlarms(hass, withSensitive(config), names)),
    ...leakIds(readLeaks(hass, config, names)),
    ...healthSensorIds(config),
    ...unifiDeviceStateIds(registries),
    // Home Assistant's own updates (by platform, never every `update.*`: a device's firmware is spec 28's) and the backup's sensors
    ...(config.upkeep.enabled ? upkeepIds(hass.states, registries, config) : []),
    // the Home sentence counts the lights on (spec 33); the tiles' grouping reads every light's group membership, so every light is followed
    ...Object.keys(hass.states).filter(id => id.startsWith('light.')),
  ];
  return [...new Set(ids.filter((id): id is string => !!id))];
}
