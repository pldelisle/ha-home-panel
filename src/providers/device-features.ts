// What a device can do: Home Assistant's `supported_features` bits by domain, named, and one reader per domain, so a control is offered only when its service exists.
// Pattern: a lookup table over a bit field (Home Assistant's `*EntityFeature` enums, copied by value) behind a small reader, below the features so Devices,
// Security and Home read the same answer (ADR 0025). Spec 31, "A kind is a model, a set of commands and a room part".
// Must not: word anything, read the registry, the config or the clock, or guess a feature from the entity's state or name.
import type {HassEntity} from '../core/hass.ts';

/** The bits of each domain's `supported_features`, as Home Assistant's `*EntityFeature` enums number them. A domain absent here has none. */
export const FEATURES = {
  /** `LockEntityFeature`. */
  lock: {open: 1},
  /** `CoverEntityFeature`. */
  cover: {
    open: 1,
    close: 2,
    setPosition: 4,
    stop: 8,
    openTilt: 16,
    closeTilt: 32,
    stopTilt: 64,
    setTiltPosition: 128,
  },
  /** `FanEntityFeature`. */
  fan: {setSpeed: 1, oscillate: 2, direction: 4, presetMode: 8, turnOff: 16, turnOn: 32},
  /** `VacuumEntityFeature` (`turnOn` and `turnOff` are deprecated in Home Assistant, kept to read old integrations). */
  vacuum: {
    turnOn: 1,
    turnOff: 2,
    pause: 4,
    stop: 8,
    returnHome: 16,
    fanSpeed: 32,
    battery: 64,
    status: 128,
    sendCommand: 256,
    locate: 512,
    cleanSpot: 1024,
    map: 2048,
    state: 4096,
    start: 8192,
  },
  /** `AlarmControlPanelEntityFeature`. */
  alarm_control_panel: {armHome: 1, armAway: 2, armNight: 4, trigger: 8, armCustomBypass: 16, armVacation: 32},
  /** `HumidifierEntityFeature`. */
  humidifier: {modes: 1},
  /** `WaterHeaterEntityFeature`. */
  water_heater: {targetTemperature: 1, operationMode: 2, awayMode: 4, onOff: 8},
  /** `ValveEntityFeature`. */
  valve: {open: 1, close: 2, setPosition: 4, stop: 8},
  /** `TodoListEntityFeature`. */
  todo: {
    createItem: 1,
    deleteItem: 2,
    updateItem: 4,
    moveItem: 8,
    setDueDate: 16,
    setDueDatetime: 32,
    setDescription: 64,
  },
} as const;

export type FeatureDomain = keyof typeof FEATURES;
export type Feature<D extends FeatureDomain> = keyof (typeof FEATURES)[D];

/** An entity's `supported_features` as a whole number; 0 when it says none or something else. */
export function featureBits(entity: HassEntity | undefined): number {
  const bits = entity?.attributes.supported_features;
  return typeof bits === 'number' && Number.isInteger(bits) && bits > 0 ? bits : 0;
}

/** The reader of one domain: whether `entity` (of that domain) says it supports `feature`. An entity of another domain supports nothing. */
const reader =
  <D extends FeatureDomain>(domain: D) =>
  (entity: HassEntity | undefined, feature: Feature<D>): boolean => {
    if (!entity?.entity_id.startsWith(domain + '.')) return false;
    const bit = FEATURES[domain][feature] as number;
    return (featureBits(entity) & bit) === bit;
  };

/** One reader per domain: `supports.cover(entity, 'setPosition')`. */
export const supports: {[D in FeatureDomain]: (entity: HassEntity | undefined, feature: Feature<D>) => boolean} = {
  lock: reader('lock'),
  cover: reader('cover'),
  fan: reader('fan'),
  vacuum: reader('vacuum'),
  alarm_control_panel: reader('alarm_control_panel'),
  humidifier: reader('humidifier'),
  water_heater: reader('water_heater'),
  valve: reader('valve'),
  todo: reader('todo'),
};
