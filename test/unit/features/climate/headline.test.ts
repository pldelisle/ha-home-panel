// comfortLine: the Climate bar's sub-line over the test house and literal houses, in English and French, in °C and °F.
import {describe, expect, test} from 'vitest';
import {comfortLine} from '../../../../src/features/climate/headline.ts';
import {climateOf} from '../../../../src/features/climate/inputs.ts';
import {fakeHass, entity} from '../../fake-hass.ts';
import {fullHouse, houseOf, storeOf, type Player} from '../media/support.ts';

const thermostat = (key: string, name: string, temperature: number | null, humidity?: number): Player => [
  `climate.${key}`,
  'heat',
  {
    friendly_name: name,
    ...(temperature !== null && {current_temperature: temperature}),
    ...(humidity !== undefined && {current_humidity: humidity}),
  },
];
const CONFIG = {
  rooms: [
    {climate: 'climate.living', key: 'living', name: 'Living room'},
    {climate: 'climate.bedroom', key: 'bedroom', name: 'Bedroom'},
  ],
};
const lineOf = (hass: ReturnType<typeof fakeHass>, config: object = CONFIG) => {
  const store = storeOf(hass, config);
  return comfortLine(climateOf(store)!, store);
};
const house = (living: number | null, bedroom: number | null, humidity?: number) =>
  houseOf([thermostat('living', 'Living', living), thermostat('bedroom', 'Bedroom', bedroom, humidity)]);

describe('comfortLine', () => {
  test('the test house is comfortable', () => {
    const store = storeOf(fullHouse);
    expect(comfortLine(climateOf(store)!, store)).toBe('The house is comfortable.');
  });

  test('names the room, why and its reading', () => {
    expect(lineOf(house(21, 21, 64))).toBe('Bedroom is humid, 64%');
    expect(lineOf(house(21, 21, 20))).toBe('Bedroom is dry, 20%');
    expect(lineOf(house(21, 26))).toBe('Bedroom is warm, 26.0°');
  });

  test('the room furthest out wins, and the others are counted', () => {
    expect(lineOf(house(17.8, 21, 64))).toBe('Living room is cold, 17.8° · 1 more room outside comfort');
    expect(lineOf(house(17.8, 21, 50))).toBe('Living room is cold, 17.8°');
    // one room out in two ways: the worse way is said (18° is 1 out, 70% is 2 out)
    expect(lineOf(house(21, 18, 62))).toBe('Bedroom is cold, 18.0°');
    expect(lineOf(house(21, 18, 70))).toBe('Bedroom is humid, 70%');
  });

  test('counts several others', () => {
    const hass = houseOf([
      thermostat('living', 'Living', 15),
      thermostat('bedroom', 'Bedroom', 16),
      thermostat('den', 'Den', 17),
    ]);
    const config = {rooms: [...CONFIG.rooms, {climate: 'climate.den', key: 'den', name: 'Den'}]};
    expect(lineOf(hass, config)).toBe('Living room is cold, 15.0° · 2 more rooms outside comfort');
  });

  test('a house in °F reads its own ranges', () => {
    const f = (temperature: number) => {
      const hass = house(temperature, temperature);
      hass.config = {...hass.config, unit_system: {temperature: '°F'}};
      return lineOf(hass);
    };
    expect(f(68)).toBe('The house is comfortable.');
    expect(f(64)).toMatch(/is cold, 64\.0°/);
  });

  test('is null when no room reads a temperature', () => {
    expect(lineOf(house(null, null, 64))).toBeNull();
    expect(lineOf(fakeHass({states: {'climate.x': entity('climate.x', 'off')}}), {rooms: []})).toBeNull();
  });

  test('speaks French', () => {
    const hass = house(21, 21, 64);
    hass.locale = {...hass.locale, language: 'fr'};
    expect(lineOf(hass)).toBe('Chambre : trop humide, 64 %');
    const comfortable = house(21, 21, 45);
    comfortable.locale = {...comfortable.locale, language: 'fr'};
    expect(lineOf(comfortable)).toBe('La maison est confortable.');
  });
});
