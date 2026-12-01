// sensorTile: a door or motion sensor's row as the model a device tile draws (spec 30 A12): an open door takes the open wash and a closed one the
// closed wash, always with the word; a sensor that sees someone takes the security tone; an offline one is neutral and says so.
import {describe, expect, test} from 'vitest';
import {securityModel, type SensorRow} from '../../../../src/features/security/model.ts';
import {sensorTile} from '../../../../src/features/security/sensor-tile.ts';
import type {SensorInputs} from '../../../../src/providers/door-motion.ts';
import {tileView} from '../../../../src/ui/device-tile-view.ts';
import {NOW, depsOf, fullHouse, type Language} from '../media/support.ts';

const MIN = 6e4;

const sensor = (over: Partial<SensorInputs> = {}): SensorInputs => ({
  id: 'binary_sensor.front_door',
  kind: 'door',
  deviceClass: 'door',
  areaId: null,
  area: '',
  name: 'Front door',
  on: false,
  available: true,
  since: NOW - 12 * MIN,
  battery: null,
  batteryId: null,
  illuminance: null,
  illuminanceId: null,
  ...over,
});

const rowOf = (over: Partial<SensorInputs>, language: Language = 'en'): SensorRow => {
  const {t, fmt} = depsOf(fullHouse, language);
  return securityModel({cameras: [], sensors: [sensor(over)]}, {now: NOW, t, fmt, batteryLow: 20}).sensors.rows[0];
};

const tileOf = (over: Partial<SensorInputs>, language: Language = 'en') => sensorTile(rowOf(over, language));

describe('a door', () => {
  test('open: the open wash (warn), a look is needed, and the word says Open', () => {
    const tile = tileOf({on: true, since: NOW - 12 * MIN, battery: 8.6});
    expect(tile).toEqual({
      kind: 'Door · for 12 min · battery 9%',
      name: 'Front door',
      state: 'Open',
      tone: 'warn',
      active: true,
      washed: false,
      attention: true,
      object: 'door',
      acts: true,
    });
  });

  test('closed: the closed wash (ok), but not active (a door at rest is not "on"), and the word says Closed', () => {
    expect(tileOf({})).toEqual({
      kind: 'Door · 12 min ago',
      name: 'Front door',
      state: 'Closed',
      tone: 'ok',
      active: false,
      washed: true,
      attention: false,
      object: 'door',
      acts: true,
    });
  });

  test('offline: no wash, and the word says Offline', () => {
    expect(tileOf({available: false, on: true})).toMatchObject({
      state: 'Offline',
      tone: 'neutral',
      active: false,
      washed: false,
      attention: false,
      kind: 'Door',
    });
  });

  test('in French, the words of the catalog', () => {
    expect(tileOf({on: true}, 'fr')).toMatchObject({kind: 'Porte · depuis 12 min', state: 'Ouverte'});
    expect(tileOf({}, 'fr')).toMatchObject({state: 'Fermée'});
  });
});

describe('a motion sensor', () => {
  test('that sees someone: the security wash, lit, the walker on its badge and no drawing', () => {
    expect(tileOf({kind: 'motion', on: true, illuminance: 120.4})).toEqual({
      kind: 'Motion · 120 lx',
      name: 'Front door',
      state: 'Motion now',
      tone: 'security',
      active: true,
      washed: false,
      attention: false,
      icon: 'walk',
      acts: true,
    });
  });

  test('at rest: neutral and unlit, with since when on the kind line', () => {
    expect(tileOf({kind: 'motion'})).toMatchObject({
      kind: 'Motion · 12 min ago',
      state: 'No motion',
      tone: 'neutral',
      active: false,
    });
  });

  test('offline: no wash, and the word says Offline', () => {
    expect(tileOf({kind: 'motion', available: false, on: true})).toMatchObject({
      state: 'Offline',
      tone: 'neutral',
      active: false,
    });
  });
});

describe('what the tile draws of it', () => {
  const {t} = depsOf(fullHouse, 'en');
  const view = (over: Partial<SensorInputs>) => tileView(tileOf(over), t);

  test('an open door and a closed one wear different washes and both say their word', () => {
    const open = view({on: true});
    const closed = view({});
    expect([open.tone, open.wash.shape, open.state]).toEqual(['warn', 'diagonal', 'Open']);
    expect([closed.tone, closed.wash.shape, closed.state]).toEqual(['ok', 'diagonal', 'Closed']);
    // only the open door is lit: Material draws a closed door neutral, not in the container a lit lamp has
    expect([open.lit, closed.lit, closed.washed]).toEqual([true, false, true]);
    expect(open.label).toBe('Front door, Open');
  });

  test('a sensor that sees nobody has no wash at all', () => {
    expect(view({kind: 'motion'}).wash).toEqual({shape: 'none'});
  });
});
