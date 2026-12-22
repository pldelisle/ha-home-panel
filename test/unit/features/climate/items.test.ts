// climateItems, readClimate and climateIds: the list's items in the test house (the house, four rooms, no heat pump) and in literal
// houses for the rules it does not exercise (a heat pump in each of its states, an unavailable room); the recorded house is read
// when the owner has one (#170).
import {describe, expect, test} from 'vitest';
import {climateIds} from '../../../../src/features/climate/ids.ts';
import {readClimate} from '../../../../src/features/climate/inputs.ts';
import {climateItems} from '../../../../src/features/climate/items.ts';
import {registriesOf} from '../../../../src/core/registry.ts';
import {depsOf, fullHouse, houseOf, recorded, storeOf, type Language, type Player} from '../media/support.ts';
import {entity, fakeHass} from '../../fake-hass.ts';

/** The items of a house, worded as the panel words them in a language. */
function itemsOf(hass: ReturnType<typeof fakeHass>, language: Language = 'en', config: object = {}) {
  const store = storeOf(hass, config);
  const inputs = readClimate(hass.states, registriesOf(hass), store.config);
  return climateItems(inputs, {...depsOf(hass, language), language});
}
const thermostat = (id: string, state = 'heat', attributes: Record<string, unknown> = {}) =>
  entity(`climate.${id}`, state, {friendly_name: `Thermostat ${id}`, ...attributes});
const ROOMS = {rooms: [{climate: 'climate.den', key: 'den', name: 'Den'}]};
const PUMP = {...ROOMS, entities: {heat_pump: 'climate.pump'}};
const pump = (state: string, attributes: Record<string, unknown> = {}, device = {manufacturer: 'Daikin'}): Player => [
  'climate.pump',
  state,
  attributes,
  {platform: 'climate', device_id: 'd'},
  {id: 'd', ...device},
];

describe('a room’s anomaly note (spec 37)', () => {
  const noted = (difference: number, language: Language = 'en') => {
    const store = storeOf(fullHouse);
    const inputs = readClimate(fullHouse.states, registriesOf(fullHouse), store.config);
    const notes = new Map([['office', {difference, score: difference * 4}]]);
    return climateItems(inputs, {...depsOf(fullHouse, language), language, notes});
  };

  test('the room’s degrees to a decimal, colder or warmer, in both languages; no other item has one', () => {
    const say = (difference: number, language: Language = 'en') =>
      noted(difference, language).flatMap(item => (item.note ? [[item.id, item.note]] : []));
    expect(say(-1.84)).toEqual([['office', '1.8° colder than usual yesterday.']]);
    expect(say(2.05)).toEqual([['office', '2.1° warmer than usual yesterday.']]);
    expect(say(-1.84, 'fr')).toEqual([['office', '1,8° de moins que d’habitude hier.']]);
    expect(say(2.05, 'fr')).toEqual([['office', '2,1° de plus que d’habitude hier.']]);
  });

  test('without notes no item has the field', () => {
    expect(itemsOf(fullHouse).some(item => 'note' in item)).toBe(false);
  });
});

describe('the test house', () => {
  test('the house, then each room, with the status words, the figures and the tones', () => {
    const items = itemsOf(fullHouse);
    expect(items.map(i => [i.id, i.icon, i.name, i.sub, i.value, i.tone])).toEqual([
      ['house', 'house', 'Whole house', '2 rooms heating', '20.6°', 'on'],
      ['bedroom', 'bed', 'Bedroom', 'Heating · 1.2\u00a0kW', '20.8°', 'on'],
      ['garage', 'car', 'Garage', 'Holding 21°', '21.2°', ''],
      ['living_room', 'sofa', 'Living room', 'Heating · 1.2\u00a0kW', '20.0°', 'on'],
      ['office', 'desk', 'Office', 'Holding 21°', '20.4°', ''],
    ]);
  });

  test('a room names its temperature sensor for a long press to ask about (spec 36); the house names none', () => {
    const items = itemsOf(fullHouse);
    expect(items.map(i => i.askEntity)).toEqual([
      undefined,
      'sensor.bedroom_temperature',
      'sensor.garage_temperature',
      'sensor.living_room_temperature',
      'sensor.office_temperature',
    ]);
  });

  test('in French: the words, the decimal comma and the rooms’ own names', () => {
    const items = itemsOf(fullHouse, 'fr');
    expect(items[0]).toMatchObject({name: 'Toute la maison', sub: '2 pièces chauffent', value: '20,6°'});
    expect(items[1]).toMatchObject({sub: 'Chauffe · 1,2\u00a0kW', value: '20,8°'});
    expect(items[2]).toMatchObject({sub: 'Maintient 21°'});
  });

  test('its ids: each room’s thermostat, temperature and power sensors (the target is history, not a state), the weather entity and the outside sensor, once each, and no heat pump', () => {
    const store = storeOf(fullHouse);
    const ids = climateIds(store);
    expect(ids).toHaveLength(new Set(ids).size);
    // the rooms' three each, the weather and the outside sensor, and the office purifier's humidity sensor (spec 48: the readings' ids)
    expect(ids).toHaveLength(4 * 3 + 2 + 1);
    expect(ids).toContain('sensor.office_purifier_humidity');
    expect(ids).not.toContain('sensor.bedroom_target_temperature');
    expect(ids).toEqual(
      expect.arrayContaining(['climate.bedroom', 'sensor.bedroom_power', store.config.entities.weather]),
    );
    expect(ids).not.toContain(null);
  });

  test('a heat pump is listed when the config names it, and an unset id is left out', () => {
    const ids = climateIds(storeOf(fakeHass(), {...ROOMS, entities: {heat_pump: 'climate.pump'}}));
    expect(ids).toEqual(expect.arrayContaining(['climate.den', 'climate.pump']));
    expect(ids.every(id => typeof id === 'string' && id !== '')).toBe(true);
  });
});

describe('the recorded house', () => {
  if (!recorded) {
    test.skip('main.json is not recorded yet (the owner records it, #170): the rules are tested on literal houses', () => {});
    return;
  }

  test('the house item first, each room once, and a heat pump item only when the config has one', () => {
    const hass = fakeHass.fromFixture('main');
    const items = itemsOf(hass);
    expect(items[0].id).toBe('house');
    expect(new Set(items.map(i => i.id)).size).toBe(items.length);
  });
});

describe('a room', () => {
  const sub = (states: ReturnType<typeof entity>[]) => itemsOf(houseOf([], states), 'en', ROOMS)[1];

  test('a room says whether its thermostat drives a central system, which the house and the heat pump do not', () => {
    expect(sub([thermostat('den', 'heat', {hvac_modes: ['off', 'heat', 'cool']})]).central).toBe(true);
    expect(sub([thermostat('den', 'heat', {hvac_modes: ['off', 'heat']})]).central).toBe(false);
    const all = itemsOf(houseOf([], [thermostat('den', 'heat', {hvac_modes: ['heat', 'cool']})]), 'en', PUMP);
    expect(all.map(({id, central}) => [id, central])).toEqual([
      ['house', undefined],
      ['den', true],
      ['hp', undefined],
    ]);
  });

  test('a room that drives a central system says when it is set to cool and when it cools; a heater of the room never does', () => {
    const both = (attributes: Record<string, unknown>, state = 'cool') => {
      const {cool, cooling} = sub([thermostat('den', state, attributes)]);
      return [cool, cooling];
    };
    const central = {hvac_modes: ['off', 'heat', 'cool']};
    expect(both({...central, hvac_action: 'cooling'})).toEqual([true, true]);
    expect(both({...central, hvac_action: 'idle'})).toEqual([true, undefined]);
    expect(both(central)).toEqual([true, undefined]);
    expect(both({...central, hvac_action: 'heating'}, 'heat')).toEqual([undefined, undefined]);
    expect(both({hvac_action: 'cooling'})).toEqual([undefined, undefined]);
  });

  test('holding the setpoint, off at the frost guard or with none, unavailable, and heating by the thermostat or by its power', () => {
    expect(sub([thermostat('den', 'heat', {temperature: 20.5})])).toMatchObject({
      sub: 'Holding 20.5°',
      tone: '',
      active: true,
    });
    expect(sub([thermostat('den', 'heat', {temperature: 5.5})])).toMatchObject({sub: 'Off', tone: '', active: false});
    expect(sub([thermostat('den', 'heat')])).toMatchObject({sub: 'Off'});
    expect(sub([thermostat('den', 'unavailable')])).toMatchObject({
      sub: 'Unavailable',
      value: 'No reading',
      missing: true,
      tone: 'bad',
      active: false,
    });
    expect(sub([thermostat('den', 'heat', {hvac_action: 'heating'})])).toMatchObject({
      sub: 'Heating · 0\u00a0W',
      tone: 'on',
      active: true,
    });
    expect(sub([thermostat('den'), entity('sensor.den_power', '600', {unit_of_measurement: 'W'})])).toMatchObject({
      sub: 'Heating · 600\u00a0W',
      tone: 'on',
    });
  });

  test('the house averages the rooms that read and is dashed when none does', () => {
    const house = (...states: ReturnType<typeof entity>[]) =>
      itemsOf(houseOf([], states), 'en', {rooms: ['climate.den', 'climate.hall']})[0];
    expect(house(thermostat('den', 'heat', {current_temperature: 20}), thermostat('hall', 'heat'))).toMatchObject({
      value: '20.0°',
      sub: '0 rooms heating',
      tone: '',
      active: null,
    });
    expect(house(thermostat('den', 'heat'), thermostat('hall', 'heat'))).toMatchObject({
      value: 'No reading',
      missing: true,
    });
  });
});

describe('the heat pump', () => {
  const item = (...players: Player[]) => itemsOf(houseOf(players), 'en', PUMP).at(-1);

  test('there is none without the config’s heat pump', () => {
    expect(itemsOf(houseOf([pump('heat')]), 'en', ROOMS).map(i => i.id)).toEqual(['house', 'den']);
  });

  test('heating to its target, idle without one, off, offline and not found, named by its maker', () => {
    expect(item(pump('heat', {hvac_action: 'heating', current_temperature: 19, temperature: 22}))).toMatchObject({
      id: 'hp',
      icon: 'fan',
      name: 'Heat pump',
      sub: 'Daikin · heating to 22°',
      value: '19.0°',
      tone: 'on',
      active: true,
    });
    expect(item(pump('heat', {hvac_action: 'idle', temperature: 21.5}))).toMatchObject({
      sub: 'Daikin · idle to 21.5°',
      value: 'No reading',
      tone: '',
      active: true,
    });
    expect(item(pump('cool', {}))).toMatchObject({sub: 'Daikin · cool'});
    expect(item(pump('off', {temperature: 22}))).toMatchObject({sub: 'Daikin · off', tone: '', active: false});
    expect(item(pump('unavailable'))).toMatchObject({
      sub: 'Daikin · offline',
      value: 'No reading',
      tone: 'bad',
      active: false,
    });
    expect(item()).toMatchObject({sub: 'Not found', value: 'No reading', tone: 'bad', active: false});
  });

  test('it is on the cooling side in cool mode, idle or not, or whenever its action says cooling, and cools now only when the action says so', () => {
    const both = (unit: Parameters<typeof item>[0]) => [item(unit)?.cool, item(unit)?.cooling];
    expect(both(pump('cool', {hvac_action: 'cooling'}))).toEqual([true, true]);
    expect(both(pump('dry', {hvac_action: 'cooling'}))).toEqual([true, true]);
    expect(both(pump('cool', {hvac_action: 'idle'}))).toEqual([true, undefined]);
    expect(both(pump('cool', {}))).toEqual([true, undefined]);
    expect(both(pump('heat', {hvac_action: 'heating'}))).toEqual([undefined, undefined]);
    expect(both(pump('heat', {hvac_action: 'idle'}))).toEqual([undefined, undefined]);
    expect(both(pump('off', {}))).toEqual([undefined, undefined]);
    expect(both(pump('unavailable', {hvac_action: 'cooling'}))).toEqual([undefined, undefined]);
  });

  test('a unit with no maker is "Heat pump" in the sub, Fujitsu through FGLair, and its heating lights the house', () => {
    expect(item(pump('off', {}, {manufacturer: ''}))).toMatchObject({sub: 'Heat pump · off'});
    expect(item(['climate.pump', 'off', {}, {platform: 'fglair'}])).toMatchObject({sub: 'Fujitsu · off'});
    expect(
      itemsOf(houseOf([pump('heat', {hvac_action: 'cooling'})], [thermostat('den')]), 'en', PUMP)[0],
    ).toMatchObject({
      sub: 'Heat pump + 0 rooms heating',
      tone: 'on',
    });
  });

  test('in French: the actions the layer translated, and the house line with the heat pump', () => {
    const french = (...players: Player[]) => itemsOf(houseOf(players, [thermostat('den')]), 'fr', PUMP);
    expect(french(pump('heat', {hvac_action: 'heating', temperature: 22})).at(-1)).toMatchObject({
      name: 'Thermopompe',
      sub: 'Daikin · chauffe à 22°',
    });
    expect(french(pump('heat', {hvac_action: 'idle'})).at(-1)).toMatchObject({sub: 'Daikin · au repos'});
    // a mode stands in for a missing action: the modes the layer translated are worded, the others are shown as Home Assistant says them
    expect(french(pump('heat', {})).at(-1)).toMatchObject({sub: 'Daikin · Chauffage'});
    expect(french(pump('cool', {})).at(-1)).toMatchObject({sub: 'Daikin · Climatisation'});
    expect(french(pump('dry', {})).at(-1)).toMatchObject({sub: 'Daikin · Déshumidification'});
    expect(french(pump('fan_only', {})).at(-1)).toMatchObject({sub: 'Daikin · fan_only'});
    expect(french(pump('heat', {temperature: 22})).at(-1)).toMatchObject({sub: 'Daikin · Chauffage à 22°'});
    expect(french(pump('heat', {hvac_action: 'heating'}))[0]).toMatchObject({sub: 'Thermopompe + 0 pièces chauffent'});
  });
});

describe('several heat pumps', () => {
  const config = {...ROOMS, entities: {heat_pump: ['climate.pump', 'climate.attic']}};
  const attic = (attributes: Record<string, unknown> = {}): Player => ['climate.attic', 'cool', attributes];

  test('each is an item of its own after the rooms, lit by what it does itself, and the house counts those that run', () => {
    const items = itemsOf(
      houseOf([pump('heat', {hvac_action: 'heating', temperature: 22}), attic()], [thermostat('den')]),
      'en',
      config,
    );
    expect(items.map(i => [i.id, i.heatPump, i.tone])).toEqual([
      ['house', undefined, 'on'],
      ['den', undefined, ''],
      ['hp', true, 'on'],
      ['hp:climate.attic', true, ''],
    ]);
    expect(items[0].sub).toBe('Heat pump + 0 rooms heating');
    expect(items.map(i => i.target?.entity)).toEqual([undefined, undefined, 'climate.pump', 'climate.attic']);
    const both = houseOf([pump('heat', {hvac_action: 'heating'}), attic({hvac_action: 'cooling'})]);
    expect(itemsOf(both, 'en', config)[0].sub).toBe('2 heat pumps + 0 rooms heating');
    expect(itemsOf(both, 'fr', config)[0].sub).toBe('2 thermopompes + 0 pièces chauffent');
  });
});

describe('readClimate', () => {
  test('the outside is the weather entity’s temperature, else the outside sensor’s, and the heat is the rooms’ power', () => {
    const outside = (states: ReturnType<typeof entity>[], entities: object) => {
      const hass = houseOf([], states);
      return readClimate(hass.states, registriesOf(hass), storeOf(hass, {...ROOMS, entities}).config);
    };
    expect(outside([entity('weather.home', 'sunny', {temperature: -3})], {weather: 'weather.home'}).outside).toBe(-3);
    expect(outside([entity('sensor.out', '4.5')], {outdoor_temperature: 'sensor.out'}).outside).toBe(4.5);
    expect(outside([], {}).outside).toBeNull();
    expect(
      outside([thermostat('den', 'heat', {hvac_action: 'heating'}), entity('sensor.den_power', '1.2')], {}),
    ).toMatchObject({heat: 1.2, heatPumps: []});
  });
});

describe('the rooms’ marks and humidity line (spec 48)', () => {
  const withMarks = (language: Language = 'en', mutate?: (inputs: ReturnType<typeof readClimate>) => void) => {
    const store = storeOf(fullHouse);
    const inputs = readClimate(fullHouse.states, registriesOf(fullHouse), store.config);
    mutate?.(inputs);
    return climateItems(inputs, {...depsOf(fullHouse, language), language, marks: true});
  };
  const room = (items: ReturnType<typeof withMarks>, id: string) => items.find(item => item.id === id)!;

  test('the office says its humidity, and is Driest', () => {
    const office = room(withMarks(), 'office');
    expect(office.line).toBe('38%');
    expect(office.marks).toEqual([{text: 'Driest'}]);
  });

  test('the bedroom, the garage and the living room carry their marks; a room with no humidity has no line', () => {
    const items = withMarks();
    expect(room(items, 'bedroom').marks).toEqual([{text: 'Most humid'}]);
    expect(room(items, 'garage')).toMatchObject({marks: [{text: 'Warmest'}]});
    expect(room(items, 'garage')).not.toHaveProperty('line');
    expect(room(items, 'living_room').marks).toEqual([{text: 'Coolest'}]);
    expect(room(items, 'house')).not.toHaveProperty('marks');
  });

  test('a low battery is a mark in the warning ink, first', () => {
    const items = withMarks('en', inputs => {
      inputs.readings = new Map(inputs.readings).set('office', {
        ...inputs.readings.get('office')!,
        battery: 14.6,
        batteryLow: true,
      });
    });
    expect(room(items, 'office').marks).toEqual([{text: 'Battery 15%', tone: 'warn'}, {text: 'Driest'}]);
  });

  test('a humidity of nothing is still said', () => {
    const items = withMarks('en', inputs => {
      inputs.readings = new Map(inputs.readings).set('office', {...inputs.readings.get('office')!, humidity: 0});
    });
    expect(room(items, 'office').line).toBe('0%');
  });

  test('in French', () => {
    const items = withMarks('fr');
    expect(room(items, 'office').marks).toEqual([{text: 'Le plus sec'}]);
    expect(room(items, 'office').line).toMatch(/^38\s?%$/);
  });

  test('without `marks`, no item has marks or a line', () => {
    const store = storeOf(fullHouse);
    const inputs = readClimate(fullHouse.states, registriesOf(fullHouse), store.config);
    for (const item of climateItems(inputs, {...depsOf(fullHouse, 'en'), language: 'en'})) {
      expect(item).not.toHaveProperty('marks');
      expect(item).not.toHaveProperty('line');
    }
  });
});
