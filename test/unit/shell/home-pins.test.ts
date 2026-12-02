// A pin from the config (`pins:`, no room) is a default item of Home (spec 40, "The library"): it is on the page with nothing saved, shows once when it is also added from the library, and the pins of a room are not Home's (ticket C10).
import {describe, expect, test} from 'vitest';
import {add, materialise, resolveLayout, type Item} from '../../../src/core/layout.ts';
import {devicesFeature} from '../../../src/features/devices/index.ts';
import {homeDefaults} from '../../../src/shell/home-defaults.ts';
import {itemKnown, itemName, libraryKinds, onHomeKeys} from '../../../src/shell/items.ts';
import {library} from '../../../src/shell/library.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import type {FeatureEnv} from '../../../src/ui/feature.ts';
import {FULL_CFG, PINS_CFG} from '../../e2e/houses.ts';
import {fullHouse, storeOf} from '../features/media/support.ts';

const envOf = (config: unknown) =>
  ({
    store: storeOf(fullHouse.next({}), config),
    rooms: [],
    roomCards: false,
    room: null,
    features: [devicesFeature],
  }) as unknown as FeatureEnv;
const keys = (items: Item[]) => items.map(i => i.key);
const english = createMessages({language: 'en', tag: 'en-CA'});

describe('the pins of the config on Home', () => {
  test('are default items: those with no room, in the config’s order, once each', () => {
    const env = envOf({...PINS_CFG, pins: [...PINS_CFG.pins, {entity: 'sensor.house_power', name: 'Again'}]});
    expect(onHomeKeys(env, 'tablet')).toEqual(['sensor:sensor.house_power', 'sensor:sensor.charger_status']);
  });

  test('are laid after the device tiles, before the scenes row, as small tiles that leave no hole, on a tablet and on a phone', () => {
    for (const [cls, columns] of [
      ['tablet', 4],
      ['phone', 2],
      ['wide', 6],
    ] as const) {
      const items = homeDefaults(envOf(PINS_CFG), cls);
      const at = keys(items).indexOf('sensor:sensor.house_power');
      expect(keys(items).slice(at, at + 2)).toEqual(['sensor:sensor.house_power', 'sensor:sensor.charger_status']);
      expect(keys(items)[at - 1]).toBe('card:devices');
      const tiles = items.slice(at, at + 2);
      expect(tiles.every(tile => tile.size === 's' || tile.size === 'w')).toBe(true);
      // two pins fill the rows of a tablet and of a phone (two wide ones, a row each on two columns); on six columns two tiles cannot fill a row, and are as wide as the grid lets them be
      const cells = tiles.reduce((total, tile) => total + (tile.size === 'w' ? 2 : 1), 0);
      if (cls !== 'wide') expect(cells % columns).toBe(0);
    }
  });

  test('are none for a house with no pin, and a pin of a room is not on Home', () => {
    expect(onHomeKeys(envOf(FULL_CFG), 'tablet')).toEqual([]);
    const items = homeDefaults(envOf(PINS_CFG), 'tablet');
    expect(keys(items)).not.toContain('sensor:sensor.water_heater_temperature');
    expect(keys(items)).not.toContain('sensor:sensor.fordpass_test_elvehplug');
    expect(keys(homeDefaults(envOf(FULL_CFG), 'tablet')).some(key => key.startsWith('sensor:'))).toBe(false);
  });

  test('is on Home when its room is one the house does not have', () => {
    const env = envOf({...FULL_CFG, pins: [{entity: 'sensor.house_power', room: 'attic'}]});
    expect(onHomeKeys(env, 'tablet')).toEqual(['sensor:sensor.house_power']);
  });

  test('is named by the config’s name', () => {
    expect(itemName('sensor:sensor.house_power', envOf(PINS_CFG))).toBe('Grid');
  });
});

describe('a pin that is also added from the library', () => {
  const env = envOf(PINS_CFG);
  const known = itemKnown(env, 'tablet');
  const defaults = homeDefaults(env, 'tablet');
  const pin = 'sensor:sensor.house_power';
  const count = (items: Item[]) => items.filter(item => item.key === pin).length;

  test('shows once when the layout saved holds it as well as the defaults', () => {
    const saved = {items: [...defaults.filter(d => d.key !== pin), {key: pin, size: 'w' as const}], hidden: []};
    const shown = resolveLayout(defaults, saved, known);
    expect(count(shown)).toBe(1);
    expect(shown.find(item => item.key === pin)?.size).toBe('w');
  });

  test('shows once when it was removed and is added again: the add takes it out of the hidden keys', () => {
    const removed = {items: defaults.filter(d => d.key !== pin), hidden: [pin]};
    expect(count(resolveLayout(defaults, removed, known))).toBe(0);
    const again = add(materialise(defaults, removed, known), pin, 's');
    expect(again.hidden).not.toContain(pin);
    expect(count(resolveLayout(defaults, again, known))).toBe(1);
  });

  test('is offered once by the library, with its check mark while the page shows it', () => {
    const groups = library(libraryKinds(env, 'tablet'), known, defaults, key => itemName(key, env), english.t, 'en');
    const entries = groups.find(g => g.group === 'sensors')!.entries.filter(entry => entry.key === pin);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({name: 'Grid', onPage: true});
  });
});
