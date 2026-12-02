// securityBar, securityLayout, lastMotion and the item keys: what Security is as a dashboard (spec 44, ADR 0047): the header bar's properties and the default items of the page, from the house's inputs.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), the shape Climate set (`<subject>Bar(inputs, deps): HeaderBarView`, `<subject>Layout(inputs): LayoutItem[]`): inputs in, the bar's chips and the
// ordered keys of the page out, every word through `deps.t`, so the page is a table test in Node. The page is a small tile for each alarm, lock, garage door, leak sensor, door sensor and motion sensor the house has, in that order, a large card
// for each camera, the Last motion card (the latest motion any motion sensor saw, wide) and, for a house with no camera at all, the card that says how to add them, as the old pane did. A house with none of these has none of them. Nothing here reads a
// camera's own motion: the bar, the order and the Last motion card are made from the alarms, the leak sensors, the door sensors and the motion sensors alone (the household's rule that nothing in the house reacts to camera motion).
// Must not: import Lit or the DOM, read an entity (`securityHouse` does), read the clock, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import type {Item, Size} from '../../core/layout.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {stateWord} from '../../devices/alarms.ts';
import {familyOf} from '../../devices/covers.ts';
import type {SensorInputs} from '../../providers/door-motion.ts';
import type {Chip} from '../../ui/card-parts.ts';
import type {HeaderBarView} from '../../ui/feature.ts';
import type {SecurityHouse} from './inputs.ts';

/** The prefixes of the keys: `alarm:<entity_id>`, `lock:<entity_id>`, `garage:<entity_id>`, `leak:<entity_id>`, `door:<entity_id>` and `motion:<entity_id>`. */
export const ALARM_PREFIX = 'alarm:';
export const LOCK_PREFIX = 'lock:';
export const GARAGE_PREFIX = 'garage:';
export const LEAK_PREFIX = 'leak:';
export const DOOR_PREFIX = 'door:';
export const MOTION_PREFIX = 'motion:';
/** The camera card's prefix, which the kind of `camera-kind.ts` has had since the cameras were items of Home. */
export const CAMERA_PREFIX = 'camera:';
/** The Last motion card, one of a kind. */
export const LAST_MOTION_KEY = 'security:motion';
/** The card of a house that has no camera: what the old pane said in its place, and the link that adds the integration. */
export const NO_CAMERAS_KEY = 'security:cameras';

/** The entity id a key of one of the prefixes names. */
export const idOfKey = (prefix: string, key: string): string => key.slice(prefix.length);

/** What the bar's chips are worded with. */
export interface SecurityBarDeps {
  t: Translate;
}

/** How alarming each alarm state is, so the bar says the worst of a house's alarms: going off, then about to, then armed (and arming), then at rest. */
const ALARM_RANK = (state: string): number =>
  state === 'triggered' ? 4 : state === 'pending' ? 3 : state.startsWith('armed_') || state === 'arming' ? 2 : 1;

/** The state of the alarm that most needs a look, or null for a house with no alarm; an alarm that cannot be reached is not counted. */
export function worstAlarm(house: Pick<SecurityHouse, 'alarms'>): string | null {
  let worst: string | null = null;
  for (const {state, available} of house.alarms) {
    if (available && (worst === null || ALARM_RANK(state) > ALARM_RANK(worst))) worst = state;
  }
  return worst;
}

/** The doors that are open: the door sensors that say so, and the garage doors and gates that are not closed. A sensor or a door that cannot be reached says nothing. */
export function openDoors(house: Pick<SecurityHouse, 'doors' | 'garages'>): number {
  const sensors = house.doors.filter(door => door.available && door.on).length;
  const garages = house.garages.filter(
    garage => garage.available && familyOf(garage.deviceClass) === 'gated' && garage.state !== 'closed',
  ).length;
  return sensors + garages;
}

/**
 * The motion sensor that saw the latest motion: one that sees someone now, else the one whose last change is the latest (it turned off then, which is when the motion ended). Null for a house with no motion sensor, or none on the air.
 * Only the motion sensors are read: a camera's own motion is not one (the household's rule).
 */
export function lastMotion(motions: readonly SensorInputs[]): SensorInputs | null {
  let latest: SensorInputs | null = null;
  for (const sensor of motions) {
    if (!sensor.available) continue;
    if (latest === null || (sensor.on && !latest.on) || (sensor.on === latest.on && sensor.since > latest.since))
      latest = sensor;
  }
  return latest;
}

/**
 * The bar of the page: the Security badge and name and the chips "All closed" (or "2 doors open", while a door sensor or a garage door says so; left out for a house with neither), the alarm's state ("Disarmed", "Armed away", "Triggered"; the
 * worst of the house's alarms, left out for a house with none), "Water leak" while a leak sensor is wet and "Motion now" while a motion sensor sees someone. The page has no range of its own: the history is in the sheets.
 */
export function securityBar(house: SecurityHouse, {t}: SecurityBarDeps): HeaderBarView {
  const doors = house.doors.length + house.garages.length > 0;
  const open = openDoors(house);
  const alarm = worstAlarm(house);
  const chips: Chip[] = [
    ...(doors
      ? [{icon: 'door' as const, text: open ? t('security.doorsOpen', {n: open}) : t('security.chip.allClosed')}]
      : []),
    ...(alarm === null ? [] : [{icon: 'shield' as const, text: stateWord(alarm, t)}]),
    ...(house.leaks.some(leak => leak.wet) ? [{icon: 'drop' as const, text: t('devices.leak.navAlert')}] : []),
    ...(house.motions.some(motion => motion.available && motion.on)
      ? [{icon: 'walk' as const, text: t('security.motionNow')}]
      : []),
  ];
  return {icon: 'shield', color: 'var(--m-purple)', heading: t('security.title'), chips};
}

const item = (key: string, size: Size): Item => ({key, size});

/**
 * The items of the page with nothing saved, the same for a phone, a tablet and a wide screen (a `w` and an `l` are the phone's full width): a small tile (`s`) for each alarm, lock, garage door or gate, leak sensor, door sensor and motion sensor,
 * in that order (a camera's own motion sensor, of an integration other than Protect, is a tile after the house's and is read for nothing else); a camera card (`l`) for each camera; the Last motion card (`w`) when the house has a motion sensor that is not a camera's; and, in a house with no camera, the card that says how to add them (`w`). An empty house has none of them but that card.
 */
export function securityLayout(house: SecurityHouse): Item[] {
  return [
    ...house.alarms.map(alarm => item(`${ALARM_PREFIX}${alarm.id}`, 's')),
    ...house.locks.map(lock => item(`${LOCK_PREFIX}${lock.id}`, 's')),
    ...house.garages.map(garage => item(`${GARAGE_PREFIX}${garage.id}`, 's')),
    ...house.leaks.map(leak => item(`${LEAK_PREFIX}${leak.id}`, 's')),
    ...house.doors.map(door => item(`${DOOR_PREFIX}${door.id}`, 's')),
    ...[...house.motions, ...house.cameraMotions].map(motion => item(`${MOTION_PREFIX}${motion.id}`, 's')),
    ...(house.cameras.length
      ? house.cameras.map(camera => item(`${CAMERA_PREFIX}${camera.id}`, 'l'))
      : [item(NO_CAMERAS_KEY, 'w')]),
    ...(house.motions.length ? [item(LAST_MOTION_KEY, 'w')] : []),
  ];
}
