// readLive: what the header's Status checks and live activities read of the house, composed from the providers.
// Pattern: a composition of readers at one place (ADR 0025): powerNow, hiloRates, hiloChallenge, hiloGateway, hydroQuebec, heatPump,
// warningCount, findCar and readCar, wallbox, doorMotionSensors, waterHeaterNow, infraAlerts and securityDigest, homeHealth and unifiNetwork (spec 28, the network in the Status checks), upkeepUpdates and upkeepBackup (spec 49, Home Assistant's own health), lightAreas (for the Home sentence, spec 33), and the device layer's readAlarms and readLeaks;
// this is the one file that knows which providers the header reads.
// Must not: import a feature, word anything a person reads, read the clock (`now` is passed in), or touch the DOM or `hass`.
import type {RepairIssue} from '../../core/api.ts';
import type {ResolvedConfig} from '../../core/config.ts';
import type {HassEntities, Registries} from '../../core/hass.ts';
import type {Names} from '../../core/i18n/names.ts';
import {withSensitive} from '../../providers/entity-kinds.ts';
import {readAlarms, type AlarmInputs} from '../../devices/alarms.ts';
import {readLeaks, type LeakInputs} from '../../devices/leaks.ts';
import {doorMotionSensors, type SensorInputs} from '../../providers/door-motion.ts';
import {warningCount} from '../../providers/environment-canada.ts';
import {findCar, readCar, type CarInputs} from '../../providers/fordpass.ts';
import {heatPumps, type HeatPumpInputs} from '../../providers/heat-pump.ts';
import {homeHealth, type HealthInputs} from '../../providers/home-health.ts';
import {
  hiloChallenge,
  hiloGateway,
  hiloRates,
  type HiloChallenge,
  type HiloGateway,
  type HiloRates,
} from '../../providers/hilo.ts';
import {hydroQuebec, type HydroQuebecInputs} from '../../providers/hydro-quebec.ts';
import {lightAreas} from '../../providers/light-areas.ts';
import {
  infraAlerts,
  securityDigest,
  type InfraAlertsInputs,
  type SecurityDigestInputs,
} from '../../providers/infra-monitoring.ts';
import {powerNow, waterHeaterNow, type PowerNow, type WaterHeaterNow} from '../../providers/power.ts';
import {upkeepBackup, upkeepUpdates, type UpkeepBackup, type UpkeepUpdate} from '../../providers/upkeep.ts';
import {unifiDeviceStateIds, unifiNetwork, type UnifiInputs} from '../../providers/unifi-network.ts';
import {wallbox, type WallboxInputs} from '../../providers/wallbox.ts';
import {healthSensorIds} from './ids.ts';

export interface LiveInputs {
  /** The instant the rules are read at, in milliseconds. */
  now: number;
  /** The live flow: each room's thermostat (present, available, its name's inputs) and, for #255, the loads. */
  power: PowerNow;
  hilo: {rates: HiloRates; challenge: HiloChallenge | null; gateway: HiloGateway | null};
  /** Null where the house has no Hydro-Québec integration. */
  hydroQuebec: HydroQuebecInputs | null;
  /** Null where the config names no heat pump. */
  heatPumps: readonly HeatPumpInputs[];
  /** Environment Canada's warnings count; null where the sensor is unset or reads no number. */
  weatherWarnings: number | null;
  /** Null where the house has no FordPass car. */
  car: CarInputs | null;
  wallbox: WallboxInputs;
  /** The door and motion sensors: doors first, then motion, each by name. */
  sensors: SensorInputs[];
  /** The water heater's power in kW and its temperature; `powerChangedAt` is when its power sensor last changed (a cycle's start when no history says better). */
  waterHeater: WaterHeaterNow;
  /** The car's battery capacity in kWh from the config, for the time to full when Ford gives none; null when unset. */
  carBatteryKwh: number | null;
  /** The alerts Prometheus fires, through Home Assistant; null where the house has no alerts sensor. */
  infraAlerts: InfraAlertsInputs | null;
  /** The nightly security digest; null where the house has none. */
  securityDigest: SecurityDigestInputs | null;
  /** The home health bridge (spec 27's `homeHealth`): the four areas' phases and the kept issues; null where the house has no bridge. */
  health: HealthInputs | null;
  /** The UniFi integration's equipment (the devices of spec 27's `unifiNetwork`), for a gateway or a switch that is offline without the bridge; null where the house has no UniFi integration. */
  unifi: Pick<UnifiInputs, 'devices'> | null;
  /** The alarm panels (spec 31): one going off is the pill's first item. */
  alarms: AlarmInputs[];
  /** The leak sensors (spec 31): one that is wet is a red item in the pill, after the alarm. */
  leaks: LeakInputs[];
  /** Home Assistant's own health (spec 49): null when `upkeep.enabled` is false. Repairs are null when not read (not an admin, not yet). */
  upkeep: {
    admin: boolean;
    repairs: readonly RepairIssue[] | null;
    updates: UpkeepUpdate[] | null;
    backup: UpkeepBackup | null;
    overdueDays: number;
  } | null;
  /** The percent a battery is low at, or under (`devices.battery_low`): the sensors' batteries are a warning at it. */
  batteryLow: number;
  /**
   * The lights of the Lights tab's tiles and how many are on, counted as the header bar's lights capsule and Home's Lights tile count them (each light, not each
   * tile), so the Home sentence says their number (spec 33); null where the house has no light tile.
   */
  lights: {count: number; on: number} | null;
}

/** The alarm panels' states, found by their ids' domain without reading any other state. */
const alarmStates = (states: HassEntities): HassEntities =>
  Object.fromEntries(
    Object.keys(states).flatMap(id => (id.startsWith('alarm_control_panel.') ? [[id, states[id]]] : [])),
  );

/** The states at these ids alone: a reader of them asks of the states only what the pill follows (`liveIds`). */
const statesAt = (states: HassEntities, ids: string[]): HassEntities =>
  Object.fromEntries(ids.flatMap(id => (id in states ? [[id, states[id]]] : [])));

/** The leak sensors' states, found by their ids' domain and class without reading any other state. */
const leakStates = (states: HassEntities): HassEntities =>
  Object.fromEntries(
    Object.keys(states).flatMap(id =>
      id.startsWith('binary_sensor.') && states[id].attributes.device_class === 'moisture' ? [[id, states[id]]] : [],
    ),
  );

/** The lights of the Lights tab's tiles, and those that are on; null with no tile. */
const lightsOf = (states: HassEntities, registries: Registries, config: ResolvedConfig, names: Names) => {
  const ids = lightAreas(states, registries, names, config).flatMap(area => area.ids);
  return ids.length ? {count: ids.length, on: ids.filter(id => states[id]?.state === 'on').length} : null;
};

/** The inputs of the house at these states, at `now`. */
export function readLive(
  states: HassEntities,
  registries: Registries,
  config: ResolvedConfig,
  names: Names,
  now: number,
  /** The repairs the shell holds (null when not read) and whether the signed-in person is an admin: Home Assistant's own health is an admin's (spec 49). */
  extra: {repairs: readonly RepairIssue[] | null; admin: boolean} = {repairs: null, admin: false},
): LiveInputs {
  const car = findCar(states);
  return {
    now,
    power: powerNow(states, config),
    hilo: {
      rates: hiloRates(states, config),
      challenge: hiloChallenge(states, config),
      gateway: hiloGateway(states, config),
    },
    hydroQuebec: hydroQuebec(states, config),
    heatPumps: heatPumps(states, registries, config),
    weatherWarnings: warningCount(states, config),
    car: car ? readCar(states, config, names, car) : null,
    wallbox: wallbox(states, config),
    sensors: doorMotionSensors(states, registries, names),
    waterHeater: waterHeaterNow(states, config),
    carBatteryKwh: config.car.battery_kwh || null,
    infraAlerts: infraAlerts(states, config),
    securityDigest: securityDigest(states, config),
    // the bridge's scope and issues sensors, and the equipment's `device_state` sensors, alone: the internet's sensors, the trackers and the ports are not the pill's
    health: homeHealth(statesAt(states, healthSensorIds(config)), config),
    unifi: unifiNetwork(statesAt(states, unifiDeviceStateIds(registries)), registries, names),
    // the alarm panels' states alone: the kinds' walk would read every entity, and the pill follows only what it reads (`liveIds`)
    // the attention of the pill reads every alarm, whoever is signed in (spec 41, D16): a triggered one says so by name, with no control
    alarms: readAlarms({states: alarmStates(states), ...registries}, withSensitive(config), names),
    leaks: readLeaks({states: leakStates(states), ...registries}, config, names),
    upkeep: config.upkeep.enabled
      ? {
          admin: extra.admin,
          repairs: extra.repairs,
          updates: upkeepUpdates(states, registries, config),
          backup: upkeepBackup(states, registries),
          overdueDays: config.upkeep.backupOverdueDays,
        }
      : null,
    batteryLow: config.devices.batteryLow,
    lights: lightsOf(states, registries, config, names),
  };
}
