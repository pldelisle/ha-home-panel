// readSecurity: the cameras and the door and motion sensors of the house, read into the inputs the model takes.
// Pattern: a composition of strategies (Gamma et al.): the cameras from every camera source in list order, the sensors from
// the shared provider (ADR 0025); the adapter list sits in `providers/cameras.ts`, where a new source is one line.
// A room view's cut (ADR 0039) is two pure functions over those inputs: `securityAreas` and `securityInArea`.
// The cameras one by one (`houseCameras`, `cameraById`) are what the library and a `camera:` item read, once for each state the house sends (`lastOf`).
// `securityHouse` is the whole page's reading (the alarms, the locks, the garage doors, the leak sensors, the doors, the motion sensors and the cameras), kept for as long as the house sends the same objects, so a page of a dozen items reads the house once.
// With the sensitive kinds kept from this person (spec 41, D16) there is no camera: `securityOptions(config)` says so to every reader.
// Must not: know an integration (that is a source), word anything a person reads, read the clock, or touch the DOM or `hass`.
import type {ResolvedConfig} from '../../core/config.ts';
import type {HassEntities, PanelHass, Registries} from '../../core/hass.ts';
import type {Names} from '../../core/i18n/names.ts';
import {lastOf} from '../../core/memo.ts';
import {areaOf, registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import type {CameraInputs, CameraSource} from '../../providers/camera-source.ts';
import {CAMERA_SOURCES} from '../../providers/cameras.ts';
import {doorMotionSensors, type SensorInputs} from '../../providers/door-motion.ts';
import {readAlarms, type AlarmInputs} from '../../devices/alarms.ts';
import {gatedCovers, readCovers, type CoverInputs} from '../../devices/covers.ts';
import {readLeaks, type LeakInputs} from '../../devices/leaks.ts';
import {readLocks, type LockInputs} from '../../devices/locks.ts';

export interface SecurityInputs {
  /** What the sources read, in list order; within a source, by name. */
  cameras: CameraInputs[];
  /** Doors first, then motion, each by name. */
  sensors: SensorInputs[];
}

/** How the house is read: the camera sources (the panel's list by default), and whether the cameras are kept from this person (spec 41, D16: `config.devices.hideSensitive`). */
export interface ReadSecurityOptions {
  sources?: readonly CameraSource[];
  hideCameras?: boolean;
}

/** The options a reader with the config passes: the cameras hidden when the config says the sensitive kinds are. */
export const securityOptions = (config: Pick<ResolvedConfig, 'devices'>): ReadSecurityOptions => ({
  hideCameras: config.devices.hideSensitive === true,
});

/** The inputs of the house at these states; no camera when they are hidden from this person. */
export function readSecurity(
  states: HassEntities,
  registries: Registries,
  names: Names,
  {sources = CAMERA_SOURCES, hideCameras = false}: ReadSecurityOptions = {},
): SecurityInputs {
  return {
    cameras: hideCameras ? [] : sources.flatMap(source => source(states, registries, names)),
    sensors: doorMotionSensors(states, registries, names),
  };
}

/** The areas the visible cameras and the door and motion sensors are in, once each; a camera or sensor with no area is in none (a room has to be an area). */
export function securityAreas(inputs: SecurityInputs, registries: Registries): string[] {
  const areas = [...inputs.cameras.map(camera => areaOf(camera.id, registries)), ...inputs.sensors.map(s => s.areaId)];
  return [...new Set(areas.filter((id): id is string => !!id))];
}

/** The inputs cut to one area: the cameras and the sensors that are in it, in the order the whole house has them. */
export function securityInArea(inputs: SecurityInputs, registries: Registries, areaId: string): SecurityInputs {
  return {
    cameras: inputs.cameras.filter(camera => areaOf(camera.id, registries) === areaId),
    sensors: inputs.sensors.filter(sensor => sensor.areaId === areaId),
  };
}

const camerasOf = lastOf(
  (hass: PanelHass, names: Names, config: Pick<ResolvedConfig, 'devices'>) =>
    readSecurity(hass.states, registriesOf(hass), names, securityOptions(config)).cameras,
);

/** Every camera the house has, in list order; the same list for the same house, empty before the house has been heard, or when the cameras are kept from this person. */
export const houseCameras = ({
  hass,
  names,
  config,
}: Pick<PanelStore, 'hass' | 'names' | 'config'>): readonly CameraInputs[] =>
  hass ? camerasOf(hass, names, config) : [];

/** One camera by its entity id, or undefined: what the `camera:` item and the library ask for. */
export const cameraById = (
  store: Pick<PanelStore, 'hass' | 'names' | 'config'>,
  id: string,
): CameraInputs | undefined => houseCameras(store).find(camera => camera.id === id);

/** Everything the Security page draws, each list in the order the page draws it. */
export interface SecurityHouse {
  alarms: AlarmInputs[];
  locks: LockInputs[];
  /** The garage doors and gates: the other covers are blinds, which the Devices page and the room views draw. */
  garages: CoverInputs[];
  leaks: LeakInputs[];
  /** The door sensors, by name. */
  doors: SensorInputs[];
  /** The motion sensors, by name: a camera's own motion is not one of them, and nothing here is read from it. */
  motions: SensorInputs[];
  /** The motion sensors of a device that is a camera (one with a `camera.*` entity of another integration than Protect, whose own are left out by the provider): a tile each, after the motion sensors, and read for nothing else (the household's rule). */
  cameraMotions: SensorInputs[];
  cameras: CameraInputs[];
}

/** The devices that hold a camera, so their motion sensors are told from the house's own. */
function cameraDevices(registries: Registries): Set<string> {
  const devices = new Set<string>();
  for (const entry of Object.values(registries.entities ?? {}))
    if (entry.device_id && entry.entity_id.startsWith('camera.')) devices.add(entry.device_id);
  return devices;
}

const houseOf = lastOf((hass: PanelHass, config: PanelStore['config'], names: Names): SecurityHouse => {
  const registries = registriesOf(hass);
  const {cameras, sensors} = readSecurity(hass.states, registries, names, securityOptions(config));
  const onCamera = cameraDevices(registries);
  const isCameraMotion = (sensor: SensorInputs): boolean =>
    onCamera.has(registries.entities?.[sensor.id]?.device_id ?? '');
  const motion = sensors.filter(sensor => sensor.kind === 'motion');
  return {
    alarms: readAlarms(hass, config, names),
    locks: readLocks(hass, config, names),
    garages: gatedCovers(readCovers(hass, config, names)),
    leaks: readLeaks(hass, config, names),
    doors: sensors.filter(sensor => sensor.kind === 'door'),
    motions: motion.filter(sensor => !isCameraMotion(sensor)),
    cameraMotions: motion.filter(isCameraMotion),
    cameras,
  };
});

/** The house as Security draws it, or null before Home Assistant has answered. */
export const securityHouse = ({
  hass,
  config,
  names,
}: Pick<PanelStore, 'hass' | 'config' | 'names'>): SecurityHouse | null => (hass ? houseOf(hass, config, names) : null);
