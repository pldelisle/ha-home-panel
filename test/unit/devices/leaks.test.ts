// The leak sensors' rules (spec 31, B11): which sensors are read, wet or dry, and what each tile says, in English and French.
import {describe, expect, test} from 'vitest';
import {leakIds, leakTile, leaksInArea, readLeaks, wetLeaks, type LeakInputs} from '../../../src/devices/leaks.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {entity, fakeHass} from '../fake-hass.ts';
import {depsOf, fullHouse, storeOf} from '../features/media/support.ts';

const leakOf = (more: Partial<LeakInputs> = {}): LeakInputs => ({
  id: 'binary_sensor.x',
  name: 'X',
  areaId: 'kitchen',
  wet: false,
  available: true,
  ...more,
});

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('the test house’s two sensors are dry; made wet, the kitchen sink’s is the one that is', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const leaks = readLeaks(fullHouse, store.config, store.names);
    expect(leaks.map(l => [l.id, l.name, l.areaId, l.wet, l.available])).toEqual([
      ['binary_sensor.kitchen_sink_leak', 'Kitchen sink leak sensor', 'kitchen', false, true],
      ['binary_sensor.utility_leak', 'Utility room leak sensor', 'garage', false, true],
    ]);
    expect(leakIds(leaks)).toEqual(['binary_sensor.kitchen_sink_leak', 'binary_sensor.utility_leak']);
    expect(leaksInArea(leaks, 'garage').map(l => l.id)).toEqual(['binary_sensor.utility_leak']);
    expect(leaksInArea(leaks, 'office')).toEqual([]);
    expect(wetLeaks(leaks)).toEqual([]);
    const wet = {...fullHouse.states['binary_sensor.kitchen_sink_leak'], state: 'on'};
    const made = fakeHass({states: {...fullHouse.states, 'binary_sensor.kitchen_sink_leak': wet}});
    expect(wetLeaks(readLeaks(made, store.config, store.names)).map(l => l.id)).toEqual([
      'binary_sensor.kitchen_sink_leak',
    ]);
  });

  test('a sensor that cannot be reached is neither wet nor an alert', () => {
    const hass = fakeHass({
      states: {
        'binary_sensor.l': entity('binary_sensor.l', 'unavailable', {device_class: 'moisture', friendly_name: 'L'}),
      },
    });
    const store = storeOf(hass, {});
    const [leak] = readLeaks(hass, store.config, store.names);
    expect([leak.wet, leak.available]).toEqual([false, false]);
    expect(wetLeaks([leak])).toEqual([]);
    expect(leakTile(leak, en).model.unavailable).toBe(true);
  });
});

describe('the tile', () => {
  test.each([
    ['dry', false, 'Dry', 'Sec', 'neutral', false],
    ['wet', true, 'Leak', 'Fuite', 'bad', true],
  ])(
    'a %s sensor says %s (%s in French), with the attention glow only when wet',
    (_name, wet, english, french, tone, attention) => {
      const leak = leakOf({wet});
      for (const [t, state] of [
        [en, english],
        [fr, french],
      ] as const) {
        const {id, model} = leakTile(leak, t);
        expect(id).toBe('binary_sensor.x');
        expect([model.name, model.state, model.tone, model.attention, model.active, model.unavailable]).toEqual([
          'X',
          state,
          tone,
          attention,
          attention,
          false,
        ]);
        expect([model.icon, model.acts]).toEqual(['drop', undefined]);
      }
      expect(leakTile(leak, en).model.kind).toBe('Leak sensor');
      expect(leakTile(leak, fr).model.kind).toBe('Détecteur de fuite');
    },
  );
});
