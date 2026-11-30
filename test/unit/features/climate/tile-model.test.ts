// climateTileModel: what a thermostat's, the house's and the heat pump's item says to `<hp-device-tile>` (ADR 0044): the words are the item's, the tone is
// heating, and a tile that needs a look is told so. Table tests over the test house and over literal items, no DOM.
import {describe, expect, test} from 'vitest';
import {climateTileModel} from '../../../../src/features/climate/tile-model.ts';
import {readClimate} from '../../../../src/features/climate/inputs.ts';
import {climateItems, type ClimateItem} from '../../../../src/features/climate/items.ts';
import {registriesOf} from '../../../../src/core/registry.ts';
import {tileView} from '../../../../src/ui/device-tile-view.ts';
import {createMessages} from '../../../../src/core/i18n/messages.ts';
import {depsOf, fullHouse, storeOf} from '../media/support.ts';

const {t} = createMessages({language: 'en', tag: 'en-CA'});

const items = (): ClimateItem[] => {
  const store = storeOf(fullHouse);
  return climateItems(readClimate(fullHouse.states, registriesOf(fullHouse), store.config), depsOf(fullHouse, 'en'));
};
const item = (id: string): ClimateItem => {
  const found = items().find(i => i.id === id);
  if (!found) throw new Error(`no item ${id}`);
  return found;
};
const literal = (over: Partial<ClimateItem>): ClimateItem => ({
  id: 'den',
  icon: 'bed',
  name: 'Den',
  sub: 'Off',
  value: '19.0°',
  tone: '',
  active: false,
  ...over,
});

describe('a room’s thermostat', () => {
  test('a room that heats is a lit heating tile: the room’s name, its reading large, its status as the kind line', () => {
    expect(climateTileModel(item('bedroom'))).toEqual({
      kind: 'Heating · 1.2\u00a0kW',
      name: 'Bedroom',
      state: '20.8°',
      tone: 'heat',
      active: true,
      attention: false,
      object: 'thermostat',
      icon: item('bedroom').icon,
      acts: true,
    });
  });

  test('a room that holds its setpoint without heating is at rest: no wash, and its status still said', () => {
    const model = climateTileModel(item('office'));
    expect(model).toMatchObject({kind: 'Holding 21°', state: '20.4°', tone: 'heat', active: false, attention: false});
    expect(tileView(model, t).wash).toEqual({shape: 'none'});
  });

  test('a room that cannot be reached needs a look, and its tile can still be tapped to open its detail', () => {
    const model = climateTileModel(literal({tone: 'bad', sub: 'Unavailable', value: 'No reading', missing: true}));
    expect(model).toMatchObject({tone: 'bad', attention: true, active: false, acts: true, state: 'No reading'});
    expect(model.unavailable).toBeUndefined();
    const view = tileView(model, t);
    expect([view.tappable, view.lit, view.wash]).toEqual([true, true, {shape: 'diagonal'}]);
  });
});

describe('the house and the heat pump', () => {
  test('the house is a thermostat that is lit while a room or the heat pump heats', () => {
    expect(climateTileModel(item('house'))).toMatchObject({
      name: 'Whole house',
      kind: '2 rooms heating',
      state: '20.6°',
      tone: 'heat',
      active: true,
      object: 'thermostat',
      icon: 'house',
    });
    expect(climateTileModel(literal({id: 'house', icon: 'house', tone: '', active: null})).active).toBe(false);
  });

  test('the heat pump is drawn as one, and lit while it runs', () => {
    const pump = literal({
      id: 'hp',
      icon: 'fan',
      name: 'Heat pump',
      sub: 'Fujitsu heating to 22°',
      tone: 'on',
      active: true,
    });
    expect(climateTileModel(pump)).toMatchObject({object: 'heatPump', tone: 'heat', active: true, icon: 'fan'});
    expect(climateTileModel({...pump, tone: '', active: false}).active).toBe(false);
  });
});
