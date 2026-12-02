// A pin from the config (`pins:`, no room) is drawn by Home's Devices part under its heading, as it always was, and is no item of the page's layout (spec 40, "The library"): the library shows it as already on Home with
// a check mark, and the pins of a room are not Home's (ticket C10).
import {describe, expect, test} from 'vitest';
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
const english = createMessages({language: 'en', tag: 'en-CA'});

describe('the pins of the config on Home', () => {
  test('are the sensors Home draws apart: those with no room, in the config’s order, once each', () => {
    const env = envOf({...PINS_CFG, pins: [...PINS_CFG.pins, {entity: 'sensor.house_power', name: 'Again'}]});
    expect(onHomeKeys(env, 'tablet')).toEqual(['sensor:sensor.house_power', 'sensor:sensor.charger_status']);
  });

  test('are no item of the default layout, on a tablet, a phone or a wide screen', () => {
    for (const cls of ['tablet', 'phone', 'wide'] as const)
      expect(homeDefaults(envOf(PINS_CFG), cls).some(item => item.key.startsWith('sensor:'))).toBe(false);
  });

  test('are none for a house with no pin, and a pin of a room is not on Home', () => {
    expect(onHomeKeys(envOf(FULL_CFG), 'tablet')).toEqual([]);
    expect(onHomeKeys(envOf(PINS_CFG), 'tablet')).not.toContain('sensor:sensor.water_heater_temperature');
  });

  test('is on Home when its room is one the house does not have', () => {
    const env = envOf({...FULL_CFG, pins: [{entity: 'sensor.house_power', room: 'attic'}]});
    expect(onHomeKeys(env, 'tablet')).toEqual(['sensor:sensor.house_power']);
  });

  test('is named by the config’s name', () => {
    expect(itemName('sensor:sensor.house_power', envOf(PINS_CFG))).toBe('Grid');
  });
});

describe('a pin in the library', () => {
  const env = envOf(PINS_CFG);
  const known = itemKnown(env, 'tablet');
  const pin = 'sensor:sensor.house_power';
  const groups = (drawn: string[]) =>
    library(libraryKinds(env, 'tablet'), known, [], key => itemName(key, env), english.t, 'en', [], {
      drawn: new Set(drawn),
    });
  const entry = (drawn: string[]) =>
    groups(drawn)
      .find(g => g.group === 'sensors')!
      .entries.find(e => e.key === pin);

  test('is offered once, with its check mark while Home draws it, so that it is not added a second time', () => {
    expect(entry(onHomeKeys(env, 'tablet'))).toMatchObject({name: 'Grid', onPage: true});
    expect(
      groups(onHomeKeys(env, 'tablet'))
        .find(g => g.group === 'sensors')!
        .entries.filter(e => e.key === pin),
    ).toHaveLength(1);
  });

  test('is a sensor like any other when Home does not draw it', () => {
    expect(entry([])).toMatchObject({name: 'Grid', onPage: false});
  });
});
