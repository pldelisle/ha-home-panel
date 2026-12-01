// climateTileModel: what a thermostat's, the house's and the heat pump's item says to `<hp-device-tile>` (ADR 0044): the words are the item's, the tone is
// heating, and a tile that needs a look is told so. Table tests over the test house and over literal items, no DOM.
import {describe, expect, test} from 'vitest';
import {climateTileModel, heaterObject} from '../../../../src/features/climate/tile-model.ts';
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
      object: 'baseboard',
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

describe('the picture of a heating tile', () => {
  const room = (over: Partial<ClimateItem> = {}) => literal({central: false, ...over});

  test('the heat pump is its indoor unit, whatever the house chose', () => {
    expect(heaterObject(literal({id: 'hp'}), {})).toBe('heatPump');
    expect(heaterObject(literal({id: 'hp'}), {hp: 'convector'})).toBe('heatPump');
  });

  test('central heating is the thermostat: the whole house, and a room whose thermostat offers cool or heat_cool', () => {
    expect(heaterObject(literal({id: 'house', active: null}), {})).toBe('thermostat');
    expect(heaterObject(literal({id: 'house', active: null}), {house: 'baseboard'})).toBe('thermostat');
    expect(heaterObject(room({central: true}), {})).toBe('thermostat');
    expect(heaterObject(room({central: true}), {den: 'convector'})).toBe('thermostat');
  });

  test('any other room is a baseboard until the house chose another picture for it', () => {
    expect(heaterObject(room(), {})).toBe('baseboard');
    expect(heaterObject(literal({}), {})).toBe('baseboard');
    expect(heaterObject(room(), undefined)).toBe('baseboard');
    expect(heaterObject(room(), {office: 'convector'})).toBe('baseboard');
  });

  test.each(['baseboard', 'convector', 'radiator', 'thermostat'] as const)(
    'a room the house chose %s for is drawn as it',
    picture => {
      expect(heaterObject(room(), {den: picture, office: 'convector'})).toBe(picture);
      expect(climateTileModel(room(), {den: picture}).object).toBe(picture);
    },
  );

  test('the tile model carries it, and draws a baseboard with no choice given', () => {
    expect(climateTileModel(room()).object).toBe('baseboard');
    expect(climateTileModel(room({central: true}), {den: 'radiator'}).object).toBe('thermostat');
    expect(climateTileModel(literal({id: 'hp'}), {}).object).toBe('heatPump');
  });
});

describe('a tile that cools', () => {
  const pump = (over: Partial<ClimateItem>) =>
    literal({id: 'hp', icon: 'fan', name: 'Heat pump', tone: 'on', active: true, ...over});

  test('heating keeps the heat tone and is lit; idle in heat mode keeps it, unlit', () => {
    expect(climateTileModel(pump({}))).toMatchObject({tone: 'heat', active: true});
    expect(climateTileModel(pump({tone: ''}))).toMatchObject({tone: 'heat', active: false});
  });

  test('cooling (its action says so) takes the cool tone and is lit, even with no power drawn', () => {
    expect(climateTileModel(pump({cool: true, cooling: true}))).toMatchObject({tone: 'cool', active: true});
    expect(climateTileModel(pump({cool: true, cooling: true, tone: ''}))).toMatchObject({tone: 'cool', active: true});
    expect(climateTileModel(pump({cooling: true, tone: ''}))).toMatchObject({tone: 'cool', active: true});
  });

  test('cool mode while it idles, or says no action, takes the cool tone but is not lit', () => {
    expect(climateTileModel(pump({cool: true, tone: ''}))).toMatchObject({tone: 'cool', active: false});
  });

  test('off keeps the rest: no glow, and the heat tone it always had', () => {
    expect(climateTileModel(pump({tone: '', active: false}))).toMatchObject({tone: 'heat', active: false});
  });

  test('a central room’s thermostat cools too, and one that cannot be reached is the alarm’s tone whatever it was doing', () => {
    expect(climateTileModel(literal({central: true, cool: true, cooling: true, active: true}))).toMatchObject({
      tone: 'cool',
      active: true,
    });
    expect(climateTileModel(literal({central: true, cool: true, active: true}))).toMatchObject({
      tone: 'cool',
      active: false,
    });
    expect(climateTileModel(literal({central: true, cool: true, cooling: true, tone: 'bad'}))).toMatchObject({
      tone: 'bad',
      active: false,
      attention: true,
    });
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
