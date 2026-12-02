// securityBar, securityLayout, worstAlarm, openDoors, lastMotion and the kinds of the Security dashboard (spec 44, Dashboards 11): the bar's chips, the default items for a phone, a tablet and a wide screen, and the kinds that know what the house has.
// The house is the test house (an alarm, two locks, a garage door, two leak sensors, a door sensor and a motion sensor, no camera) and literal houses for the cases it does not have; every word is the panel's own, through the store's `t`.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../../src/core/layout.ts';
import {
  lastMotion,
  openDoors,
  securityBar,
  securityLayout,
  worstAlarm,
} from '../../../../src/features/security/dashboard.ts';
import {securityFeature} from '../../../../src/features/security/index.ts';
import {securityHouse} from '../../../../src/features/security/inputs.ts';
import {
  alarmKind,
  doorKind,
  garageKind,
  lastMotionKind,
  leakKind,
  lockKind,
  motionKind,
  noCamerasKind,
  securityKinds,
} from '../../../../src/features/security/kinds.ts';
import type {SensorInputs} from '../../../../src/providers/door-motion.ts';
import {dashboardDefaults} from '../../../../src/shell/page-layout.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {fakeHass} from '../../fake-hass.ts';
import * as bare from '../../../houses/bare.mjs';
import {fullHouse, houseOf, storeOf, type Player} from '../media/support.ts';

const CLASSES: LayoutClass[] = ['phone', 'tablet', 'wide'];
const envOf = (hass: ReturnType<typeof houseOf>, config: object = {}) => {
  const store = storeOf(hass, config);
  return {
    store,
    env: {store, features: [securityFeature], rooms: [], roomCards: true, room: null} as unknown as FeatureEnv,
  };
};
const houseAt = (hass: ReturnType<typeof houseOf>, config: object = {}) => {
  const {store, env} = envOf(hass, config);
  return {house: securityHouse(store)!, store, env};
};

const PROTECT = {platform: 'unifiprotect'};
const camera = (id: string, name: string): Player => [
  `camera.${id}`,
  'idle',
  {friendly_name: name},
  {...PROTECT, device_id: id},
  {id, name},
];
const door = (id: string, state: string, extra: Record<string, unknown> = {}): Player => [
  `binary_sensor.${id}`,
  state,
  {device_class: 'door', friendly_name: id, ...extra},
  {platform: 'zha', device_id: id},
  {id, name: id},
];
const motion = (id: string, state: string): Player => [
  `binary_sensor.${id}`,
  state,
  {device_class: 'motion', friendly_name: id},
  {platform: 'zha', device_id: id},
  {id, name: id},
];

describe('securityBar', () => {
  test('the test house: the Security heading, the doors, the alarm and the motion sensor that sees someone', () => {
    const {house, store} = houseAt(fullHouse, FULL_CFG);
    const bar = securityBar(house, store);
    expect(bar.heading).toBe('Security');
    expect(bar.icon).toBe('shield');
    expect(bar.chips.map(chip => [chip.icon, chip.text])).toEqual([
      ['door', 'All closed'],
      ['shield', 'Disarmed'],
      ['walk', 'Motion now'],
    ]);
    // the page has no range of its own: the history is in the sheets
    expect(bar.ranges).toBeUndefined();
    expect(bar.covers).toBeUndefined();
  });

  test('a door that is open, or a garage door that is not closed, is counted and said', () => {
    const {house, store} = houseAt(fullHouse, FULL_CFG);
    expect(openDoors(house)).toBe(0);
    const open = {...house, doors: house.doors.map(d => ({...d, on: true}))};
    expect(securityBar(open, store).chips[0].text).toBe('1 door open');
    const both = {...open, garages: house.garages.map(g => ({...g, state: 'opening'}))};
    expect(openDoors(both)).toBe(2);
    expect(securityBar(both, store).chips[0].text).toBe('2 doors open');
  });

  test('a door or a garage door that cannot be reached says nothing', () => {
    const {house} = houseAt(fullHouse, FULL_CFG);
    const off = {
      ...house,
      doors: house.doors.map(d => ({...d, on: true, available: false})),
      garages: house.garages.map(g => ({...g, state: 'open', available: false})),
    };
    expect(openDoors(off)).toBe(0);
  });

  test('a leak says so while a sensor is wet; the alarm says the worst of the alarms', () => {
    const {house, store} = houseAt(fullHouse, FULL_CFG);
    const wet = {...house, leaks: house.leaks.map((leak, i) => ({...leak, wet: i === 0}))};
    expect(securityBar(wet, store).chips.map(chip => chip.text)).toContain('Water leak');
    const going = {...house, alarms: house.alarms.map(a => ({...a, state: 'triggered'}))};
    expect(securityBar(going, store).chips.map(chip => chip.text)).toContain('Triggered');
  });

  test('a house with nothing of the kind has the heading and no chip', () => {
    const {house, store} = houseAt(houseOf([]));
    expect(securityBar(house, store)).toEqual({
      icon: 'shield',
      color: 'var(--m-purple)',
      heading: 'Security',
      chips: [],
    });
  });

  test('no motion chip while the motion sensors are quiet or off the air', () => {
    const {house, store} = houseAt(houseOf([motion('hall', 'off'), motion('den', 'unavailable')]));
    expect(securityBar(house, store).chips).toEqual([]);
    const off = {...house, motions: house.motions.map(m => ({...m, on: true, available: false}))};
    expect(securityBar(off, store).chips).toEqual([]);
  });

  test('a camera that moves says nothing in the bar (the household’s rule)', () => {
    const porch = camera('porch', 'Porch');
    const hass = houseOf([porch, ['binary_sensor.porch_motion', 'on', {}, {...PROTECT, device_id: 'porch'}]]);
    const {house, store} = houseAt(hass);
    expect(house.cameras[0].motion?.on).toBe(true);
    expect(securityBar(house, store).chips).toEqual([]);
  });

  test('the motion sensor of a camera of another integration keeps its tile and counts for neither the chip, the order nor the Last motion card', () => {
    const reolink = (id: string, state: string): Player => [
      id,
      state,
      {device_class: 'motion', friendly_name: id},
      {platform: 'reolink', device_id: 'drive'},
      {id: 'drive', name: 'Drive'},
    ];
    const drive: Player = [
      'camera.drive',
      'idle',
      {friendly_name: 'Drive'},
      {platform: 'reolink', device_id: 'drive'},
      {id: 'drive', name: 'Drive'},
    ];
    const hass = houseOf([drive, reolink('binary_sensor.drive_motion', 'on'), motion('hall', 'off')]);
    const {house, store} = houseAt(hass);
    expect(house.motions.map(m => m.id)).toEqual(['binary_sensor.hall']);
    expect(house.cameraMotions.map(m => m.id)).toEqual(['binary_sensor.drive_motion']);
    expect(securityBar(house, store).chips).toEqual([]);
    expect(lastMotion(house.motions)?.id).toBe('binary_sensor.hall');
    expect(securityLayout(house).map(i => i.key)).toEqual([
      'motion:binary_sensor.hall',
      'motion:binary_sensor.drive_motion',
      'security:cameras',
      'security:motion',
    ]);
    // a house whose only motion sensor is a camera's has no Last motion card
    const only = houseAt(houseOf([drive, reolink('binary_sensor.drive_motion', 'on')])).house;
    expect(securityLayout(only).map(i => i.key)).toEqual(['motion:binary_sensor.drive_motion', 'security:cameras']);
  });
});

describe('worstAlarm', () => {
  const alarms = (...states: [string, boolean?][]) => ({
    alarms: states.map(([state, available = true], i) => ({id: `a${i}`, state, available})) as never,
  });

  test.each([
    [[['disarmed']], 'disarmed'],
    [[['disarmed'], ['armed_away']], 'armed_away'],
    [[['armed_home'], ['arming']], 'armed_home'],
    [[['armed_away'], ['pending']], 'pending'],
    [[['pending'], ['triggered'], ['armed_away']], 'triggered'],
    [[['triggered', false], ['disarmed']], 'disarmed'],
    [[['triggered', false]], null],
    [[], null],
  ] as [[string, boolean?][], string | null][])('%j is %s', (states, worst) => {
    expect(worstAlarm(alarms(...states))).toBe(worst);
  });
});

describe('lastMotion', () => {
  const sensor = (id: string, on: boolean, since: number, available = true) =>
    ({id, on, since, available}) as SensorInputs;

  test('a sensor that sees someone now, else the one that turned off last', () => {
    expect(lastMotion([sensor('a', false, 10), sensor('b', false, 30), sensor('c', false, 20)])?.id).toBe('b');
    expect(lastMotion([sensor('a', true, 10), sensor('b', false, 30)])?.id).toBe('a');
    expect(lastMotion([sensor('a', false, 30), sensor('b', true, 10)])?.id).toBe('b');
    expect(lastMotion([sensor('a', true, 10), sensor('b', true, 30)])?.id).toBe('b');
    expect(lastMotion([sensor('a', true, 30), sensor('b', true, 10)])?.id).toBe('a');
  });

  test('a sensor off the air is not read; none at all is none', () => {
    expect(lastMotion([sensor('a', true, 10, false), sensor('b', false, 5)])?.id).toBe('b');
    expect(lastMotion([sensor('a', true, 10, false)])).toBeNull();
    expect(lastMotion([])).toBeNull();
  });
});

describe('securityLayout', () => {
  test('the test house: the alarm, the two locks, the garage door, the two leak sensors, the door and the motion sensor (all `s`), then the Last motion card and the card that adds cameras', () => {
    const {house} = houseAt(fullHouse, FULL_CFG);
    expect(securityLayout(house).map(({key, size}) => [key, size])).toEqual([
      ['alarm:alarm_control_panel.house_alarm', 's'],
      ['lock:lock.front_door', 's'],
      ['lock:lock.back_door', 's'],
      ['garage:cover.garage_door', 's'],
      ['leak:binary_sensor.kitchen_sink_leak', 's'],
      ['leak:binary_sensor.utility_leak', 's'],
      ['door:binary_sensor.front_door', 's'],
      ['motion:binary_sensor.hall_motion', 's'],
      ['security:cameras', 'w'],
      ['security:motion', 'w'],
    ]);
  });

  test('a camera is a large card in the place of the card that adds cameras', () => {
    const {house} = houseAt(houseOf([camera('porch', 'Porch'), camera('yard', 'Yard'), door('front', 'off')]));
    expect(securityLayout(house).map(({key, size}) => [key, size])).toEqual([
      ['door:binary_sensor.front', 's'],
      ['camera:camera.porch', 'l'],
      ['camera:camera.yard', 'l'],
    ]);
  });

  test('a house that has nothing of the kind has only the card that says how to add cameras (what the old page said in their place)', () => {
    const {house} = houseAt(houseOf([]));
    expect(securityLayout(house)).toEqual([{key: 'security:cameras', size: 'w'}]);
  });

  test('is the same for a phone, a tablet and a wide screen, through the descriptor, for the house and for an empty one', () => {
    const full = envOf(fullHouse, FULL_CFG).env;
    const empty = envOf(fakeHass.fromHouse(bare)).env;
    const [first] = CLASSES.map(cls => dashboardDefaults(securityFeature, full, cls));
    for (const cls of CLASSES) {
      expect(dashboardDefaults(securityFeature, full, cls)).toEqual(first);
      expect(dashboardDefaults(securityFeature, empty, cls).map(i => i.key)).toEqual(['security:cameras']);
    }
    expect(first).toHaveLength(10);
  });

  test('before Home Assistant has answered the page has no item and the bar is the name alone', () => {
    const early = {store: {hass: null, t: (key: string) => key}} as unknown as FeatureEnv;
    expect(securityFeature.dashboard!.defaultLayout('tablet', early)).toEqual([]);
    expect(securityFeature.dashboard!.header(early)).toEqual({
      icon: 'shield',
      color: 'var(--m-purple)',
      heading: 'security.title',
      chips: [],
    });
  });

  test('the bar of the descriptor is the bar of the house', () => {
    const {env} = envOf(fullHouse, FULL_CFG);
    expect(securityFeature.dashboard!.header(env).chips.map(chip => chip.text)).toEqual([
      'All closed',
      'Disarmed',
      'Motion now',
    ]);
  });
});

describe('the kinds', () => {
  const {env} = envOf(fullHouse, FULL_CFG);
  const empty = envOf(fakeHass.fromHouse(bare)).env;

  test('are listed beside the camera card, the page’s keys all known to them', () => {
    expect(securityFeature.items).toHaveLength(securityKinds.length + 1);
    const known = new Set(securityFeature.items!.flatMap(kind => kind.keys(env, 'tablet')));
    for (const {key} of securityLayout(securityHouse(env.store)!).filter(item => item.key !== 'security:cameras')) {
      expect(known.has(key), key).toBe(true);
    }
  });

  test.each([
    [alarmKind, 'alarm:', 'devices', ['alarm:alarm_control_panel.house_alarm']],
    [lockKind, 'lock:', 'devices', ['lock:lock.front_door', 'lock:lock.back_door']],
    [garageKind, 'garage:', 'devices', ['garage:cover.garage_door']],
    [leakKind, 'leak:', 'devices', ['leak:binary_sensor.kitchen_sink_leak', 'leak:binary_sensor.utility_leak']],
    [doorKind, 'door:', 'sensors', ['door:binary_sensor.front_door']],
    [motionKind, 'motion:', 'sensors', ['motion:binary_sensor.hall_motion']],
  ])('%#: a small tile for each thing, small or wide, small to begin with', (kind, prefix, group, keys) => {
    expect(kind).toMatchObject({prefix, group, sizes: ['s', 'w'], default: 's'});
    expect(kind.keys(env, 'tablet')).toEqual(keys);
    expect(kind.keys(empty, 'tablet')).toEqual([]);
    for (const key of keys) {
      expect(kind.known(key, env, 'phone')).toBe(true);
      expect(kind.known(`${key}_gone`, env, 'phone')).toBe(false);
      expect(kind.known(key, empty, 'phone')).toBe(false);
    }
    expect(kind.known(`${prefix}nothing`, {store: {hass: null}} as unknown as FeatureEnv, 'tablet')).toBe(false);
    expect(kind.keys({store: {hass: null}} as unknown as FeatureEnv, 'tablet')).toEqual([]);
  });

  test('are named as the house names them, and sit in the room the device does; a thing that is gone takes the name of its entity', () => {
    expect(lockKind.name('lock:lock.front_door', env)).toBe('Front door lock');
    expect(lockKind.name('lock:lock.gone', env)).toBe(env.store.names.name('lock.gone'));
    expect(doorKind.name('door:binary_sensor.front_door', env)).toBe('Front door');
    expect(lockKind.area!('lock:lock.back_door', env)).toBe('kitchen');
    expect(lockKind.area!('lock:lock.gone', env)).toBeNull();
    expect(garageKind.name('garage:cover.garage_door', env)).toBe('Garage door');
    expect(alarmKind.name('alarm:alarm_control_panel.house_alarm', env)).toBe('House alarm');
  });

  test('draw the one element, keyed and sized for the page grid, told which part it is and the thing it is for', () => {
    const drawn = lockKind.template('lock:lock.front_door', 's', env, {active: true} as never);
    expect(drawn.strings.join('')).toContain('<hp-security-item');
    expect(drawn.values).toEqual(['lock:lock.front_door', 's', 'lock', 'lock.front_door', true]);
    expect(doorKind.template('door:binary_sensor.front_door', 'w', env, {active: false} as never).values).toEqual([
      'door:binary_sensor.front_door',
      'w',
      'door',
      'binary_sensor.front_door',
      false,
    ]);
  });

  test('the Last motion card is one of a kind, known while the house has a motion sensor; the card that adds cameras while it has no camera', () => {
    expect(lastMotionKind).toMatchObject({prefix: 'security:motion', group: 'cards', sizes: ['s', 'w'], default: 'w'});
    expect(lastMotionKind.keys(env, 'tablet')).toEqual(['security:motion']);
    expect(lastMotionKind.known('security:motion', env, 'phone')).toBe(true);
    expect(lastMotionKind.known('security:motion', empty, 'phone')).toBe(false);
    expect(lastMotionKind.keys(empty, 'tablet')).toEqual([]);
    expect(lastMotionKind.name('security:motion', env)).toBe('Last motion');
    expect(lastMotionKind.template('security:motion', 'w', env, {active: true} as never).values).toEqual([
      'security:motion',
      'w',
      'last',
      '',
      true,
    ]);
    expect(noCamerasKind).toMatchObject({prefix: 'security:cameras', sizes: ['w', 'l'], default: 'w'});
    expect(noCamerasKind.keys(env, 'tablet')).toEqual(['security:cameras']);
    expect(noCamerasKind.name('security:cameras', env)).toBe('No cameras yet');
    const withCamera = envOf(houseOf([camera('porch', 'Porch')])).env;
    expect(noCamerasKind.known('security:cameras', withCamera, 'tablet')).toBe(false);
    expect(noCamerasKind.keys(withCamera, 'tablet')).toEqual([]);
    expect(noCamerasKind.known('security:cameras', {store: {hass: null}} as unknown as FeatureEnv, 'tablet')).toBe(
      false,
    );
  });
});
