// The Security item kinds (spec 44, spec 40, "The item registry"): a small tile for the alarm, each lock, each garage door or gate, each leak sensor, each door sensor and each motion sensor, the Last motion card and the card of a house with no camera,
// each as a kind a page of the page grid can hold. The camera card is the `camera:` kind of `camera-kind.ts`, which the cameras have been items of Home by since spec 40.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); one element, `<hp-security-item>`, draws them all, told which by `which` and, for a
// tile, `sel`. A kind is known while the house has what it shows: a house with no alarm has no alarm tile, one with no camera no camera card (and the card that says how to add one). The devices are the library's Devices, by the room they sit in, and the
// sensors its Sensors; the two cards are its Cards.
// Must not: read an entity but through `inputs.ts` (`securityHouse`), draw (the element does), send a command, or import the shell or another feature.
import {html} from 'lit';
import type {Size} from '../../core/layout.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import './security-item.ts'; // defines <hp-security-item>
import {
  ALARM_PREFIX,
  DOOR_PREFIX,
  GARAGE_PREFIX,
  LAST_MOTION_KEY,
  LEAK_PREFIX,
  LOCK_PREFIX,
  MOTION_PREFIX,
  NO_CAMERAS_KEY,
  idOfKey,
} from './dashboard.ts';
import {securityHouse, type SecurityHouse} from './inputs.ts';
import type {ItemPart} from './security-item.ts';

/** The item as the grid's child: the one element, told which part of Security it is and the device it is for. */
const draw = (which: ItemPart, sel: string) =>
  function template(key: string, size: Size, _env: FeatureEnv, ctx: ItemContext) {
    return html`<hp-security-item
      data-key=${key}
      data-size=${size}
      .which=${which}
      .sel=${sel}
      .active=${ctx.active}
    ></hp-security-item>`;
  };

/** What the house has of one thing: a list of devices with their ids, names and areas. */
interface Thing {
  id: string;
  name: string;
  areaId: string | null;
}

/** A kind of small tile for each thing a list of the house names. */
function tiles(
  prefix: string,
  part: ItemPart,
  group: 'devices' | 'sensors',
  list: (house: SecurityHouse) => readonly Thing[],
): ItemKind {
  const find = (key: string, env: FeatureEnv): Thing | undefined => {
    const house = securityHouse(env.store);
    return house ? list(house).find(thing => thing.id === idOfKey(prefix, key)) : undefined;
  };
  return {
    prefix,
    group,
    sizes: ['s', 'w'],
    default: 's',
    keys: env => {
      const house = securityHouse(env.store);
      return house ? list(house).map(thing => `${prefix}${thing.id}`) : [];
    },
    known: (key, env) => find(key, env) !== undefined,
    name: (key, env) => find(key, env)?.name ?? env.store.names.name(idOfKey(prefix, key)),
    area: (key, env) => find(key, env)?.areaId ?? null,
    template: (key, size, env, ctx) => draw(part, idOfKey(prefix, key))(key, size, env, ctx),
  };
}

/** `alarm:<entity_id>`: the alarm panel's tile (`s`), which a tap opens the sheet of: its history, then the modes it arms in. */
export const alarmKind = tiles(ALARM_PREFIX, 'alarm', 'devices', house => house.alarms);
/** `lock:<entity_id>`: a lock's tile (`s`): the corner's button locks it and asks before it unlocks, a tap opens its sheet (its history, then its actions and its battery). */
export const lockKind = tiles(LOCK_PREFIX, 'lock', 'devices', house => house.locks);
/** `garage:<entity_id>`: a garage door's or a gate's tile (`s`): the corner's button closes it or stops it and asks before it opens, a tap opens its sheet. */
export const garageKind = tiles(GARAGE_PREFIX, 'garage', 'devices', house => house.garages);
/** `leak:<entity_id>`: a leak sensor's tile (`s`): Dry, or Leak with the glow; a tap opens its history. */
export const leakKind = tiles(LEAK_PREFIX, 'leak', 'devices', house => house.leaks);
/** `door:<entity_id>`: a door or window sensor's tile (`s`), which a tap opens the history of. */
export const doorKind = tiles(DOOR_PREFIX, 'door', 'sensors', house => house.doors);
/** `motion:<entity_id>`: a motion sensor's tile (`s`), which a tap opens the history of. */
export const motionKind = tiles(MOTION_PREFIX, 'motion', 'sensors', house => [
  ...house.motions,
  ...house.cameraMotions,
]);

/** One of a kind: the key says it whole. */
const single = (
  key: string,
  part: ItemPart,
  spec: Pick<ItemKind, 'sizes' | 'default'>,
  known: (house: SecurityHouse) => boolean,
  name: (env: FeatureEnv) => string,
): ItemKind => ({
  prefix: key,
  group: 'cards',
  ...spec,
  keys: env => {
    const house = securityHouse(env.store);
    return house && known(house) ? [key] : [];
  },
  known: (_key, env) => {
    const house = securityHouse(env.store);
    return house !== null && known(house);
  },
  name: (_key, env) => name(env),
  template: draw(part, ''),
});

/** `security:motion`: the Last motion card (`w`): the latest motion a motion sensor saw, which a tap opens the history of. A camera's own motion is not read. */
export const lastMotionKind = single(
  LAST_MOTION_KEY,
  'last',
  {sizes: ['s', 'w'], default: 'w'},
  house => house.motions.length > 0,
  env => env.store.t('security.lastMotionCard'),
);

/** `security:cameras`: the card of a house with no camera at all (`w`), which says so and links to adding UniFi Protect, as the old page did in the cameras' place. */
export const noCamerasKind = single(
  NO_CAMERAS_KEY,
  'nocam',
  {sizes: ['w', 'l'], default: 'w'},
  house => house.cameras.length === 0,
  env => env.store.t('security.noCamerasYet'),
);

/** Every kind Security contributes beside the camera card, in the order the library and a layout meet them. */
export const securityKinds: readonly ItemKind[] = [
  alarmKind,
  lockKind,
  garageKind,
  leakKind,
  doorKind,
  motionKind,
  lastMotionKind,
  noCamerasKind,
];
