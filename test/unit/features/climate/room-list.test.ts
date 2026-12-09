// roomRows (room-list.ts): the Climate list's rows over literal houses, in English and French: the comfort dot, the readings with their trends and their warning, the setpoint and its light, and the sentence a screen reader hears.
import {describe, expect, test} from 'vitest';
import {climateOf} from '../../../../src/features/climate/inputs.ts';
import {roomRows} from '../../../../src/features/climate/room-list.ts';
import type {RoomTrend} from '../../../../src/features/climate/trends.ts';
import {houseOf, storeOf, type Player} from '../media/support.ts';

const thermostat = (key: string, name: string, state: string, attributes: Record<string, unknown>): Player => [
  `climate.${key}`,
  state,
  {friendly_name: name, ...attributes},
];
const CONFIG = {
  rooms: [
    {climate: 'climate.living', key: 'living', name: 'Living'},
    {climate: 'climate.bed', key: 'bed', name: 'Bed'},
    {climate: 'climate.office', key: 'office', name: 'Office'},
    {climate: 'climate.den', key: 'den', name: 'Den'},
  ],
};
const house = houseOf([
  thermostat('living', 'Living', 'heat', {current_temperature: 21, current_humidity: 52, temperature: 21}),
  thermostat('bed', 'Bed', 'heat', {current_temperature: 18, current_humidity: 64, temperature: 5}),
  thermostat('office', 'Office', 'heat', {current_temperature: 20, temperature: 21, hvac_action: 'heating'}),
  thermostat('den', 'Den', 'unavailable', {}),
]);
const trends = new Map<string, RoomTrend>([
  ['living', {temperature: 'up', humidity: 'up'}],
  ['bed', {temperature: 'down', humidity: null}],
]);

const rowsOf = (config: object = CONFIG) => {
  const store = storeOf(house, config);
  return roomRows(climateOf(store)!, trends, store);
};

describe('roomRows', () => {
  test('a row for each room, in order, with its readings, trends and setpoint', () => {
    const [living, bed, office, den] = rowsOf();
    expect(living).toMatchObject({
      id: 'living',
      name: 'Living',
      dot: 'ok',
      temperature: {text: '21.0°', trend: 'up', out: false},
      humidity: {text: '52%', trend: 'up', out: false},
      setpoint: '21.0°',
      lit: null,
    });
    expect(living.label).toBe('Living, 21.0°, rising, humidity 52%, rising, set to 21.0°');
    // cold and humid: the dot warns, each reading on its own range; the setpoint at the frost guard is Off
    expect(bed).toMatchObject({
      dot: 'warn',
      temperature: {text: '18.0°', trend: 'down', out: true},
      humidity: {text: '64%', trend: null, out: true},
      setpoint: 'Off',
    });
    expect(bed.label).toBe('Bed, 18.0°, falling, humidity 64%, set to Off, outside comfort');
    // heating: the setpoint is lit; no humidity, no humidity cell
    expect(office).toMatchObject({humidity: null, setpoint: '21.0°', lit: 'heat'});
    expect(office.label).toBe('Office, 20.0°, set to 21.0°, heating');
    // a thermostat that does not answer: a faint dot, no reading, no setpoint
    expect(den).toMatchObject({dot: 'off', temperature: null, humidity: null, setpoint: null, lit: null});
    expect(den.label).toBe('Den, Unavailable');
  });

  test('a room cooling lights its setpoint cool', () => {
    const cooling = houseOf([
      thermostat('living', 'Living', 'cool', {
        current_temperature: 24,
        temperature: 22,
        hvac_action: 'cooling',
        hvac_modes: ['off', 'cool', 'heat'],
      }),
    ]);
    const store = storeOf(cooling, {rooms: [CONFIG.rooms[0]]});
    const [living] = roomRows(climateOf(store)!, new Map(), store);
    expect(living.lit).toBe('cool');
    expect(living.label).toBe('Living, 24.0°, set to 22.0°, cooling');
  });

  test('in Québec French', () => {
    const hass = houseOf([
      thermostat('living', 'Living', 'heat', {current_temperature: 21, current_humidity: 52, temperature: 21}),
      thermostat('office', 'Office', 'heat', {current_temperature: 20, temperature: 21, hvac_action: 'heating'}),
    ]);
    hass.locale = {...hass.locale, language: 'fr'};
    const store = storeOf(hass, {rooms: [CONFIG.rooms[0], CONFIG.rooms[2]]});
    const [living, office] = roomRows(climateOf(store)!, trends, store);
    expect(living.humidity?.text).toBe('52 %');
    expect(living.label).toBe('Living, 21,0°, en hausse, humidité 52 %, en hausse, réglé à 21,0°');
    expect(office.label).toBe('Bureau, 20,0°, réglé à 21,0°, en chauffe');
  });
});
