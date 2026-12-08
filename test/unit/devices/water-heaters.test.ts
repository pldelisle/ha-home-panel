// The water heaters' rules (spec 31, B9): which `water_heater` entities are read (and that Energy's water-heater power sensor is not one), what each tile says
// (the temperature and the mode), and the sheet with only the controls the water heater supports, in English and French.
import {describe, expect, test} from 'vitest';
import {
  modeWord,
  readWaterHeaters,
  shownWaterHeater,
  waterHeaterIds,
  waterHeaterSheet,
  waterHeaterTile,
  waterHeatersInArea,
  type WaterHeaterInputs,
} from '../../../src/devices/water-heaters.ts';
import {deviceKeys} from '../../../src/providers/device-commands.ts';
import type {Overlay} from '../../../src/ui/overlay-store.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {entity, fakeHass} from '../fake-hass.ts';
import {ENERGY_WATER_SHEET} from '../../../src/providers/water-heater-switch.ts';
import {WATER_SHEET} from '../../../src/features/energy/sheets.ts';
import {depsOf, fullHouse, storeOf} from '../features/media/support.ts';

const none: Overlay = (_key, current) => current;
const holding =
  (key: string, value: unknown): Overlay =>
  (k, current) =>
    k === key ? (value as typeof current) : current;

const heaterOf = (mode: string, more: Partial<WaterHeaterInputs> = {}): WaterHeaterInputs => ({
  id: 'water_heater.x',
  name: 'X',
  areaId: 'garage',
  state: mode,
  available: mode !== 'unavailable',
  target: 50,
  current: 49,
  min: 40,
  max: 60,
  mode,
  modes: ['eco', 'electric', 'off'],
  away: false,
  can: {target: true, mode: true, away: true},
  switched: false,
  heating: null,
  reads: [],
  ...more,
});

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('the garage’s tank in eco, with its temperatures, modes and services; the energy power sensor is not one', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const heaters = readWaterHeaters(fullHouse, store.config, store.names);
    expect(heaters.map(h => [h.id, h.areaId, h.state, h.mode, h.target, h.current, h.min, h.max, h.away])).toEqual([
      ['water_heater.tank', 'garage', 'eco', 'eco', 50, 49, 40, 60, false],
    ]);
    expect(heaters[0].modes).toEqual(['eco', 'electric', 'off']);
    expect(heaters[0].can).toEqual({target: true, mode: true, away: true});
    expect(waterHeaterIds(heaters)).toEqual(['water_heater.tank']);
    expect(waterHeatersInArea(heaters, 'garage')).toHaveLength(1);
    expect(waterHeatersInArea(heaters, 'office')).toEqual([]);
    expect(fullHouse.states['sensor.water_heater_power']).toBeDefined();
    expect(heaters.map(h => h.id)).not.toContain('sensor.water_heater_power');
  });

  test('with no operation_mode the state is the mode; away reads on and off, else not at all', () => {
    const hass = fakeHass({
      states: {
        'water_heater.a': entity('water_heater.a', 'gas', {away_mode: 'on', supported_features: 0}),
        'water_heater.b': entity('water_heater.b', 'off', {}),
      },
    });
    const store = storeOf(hass, {});
    const [a, b] = readWaterHeaters(hass, store.config, store.names);
    expect([a.mode, a.away, a.can, a.target, a.min, a.modes]).toEqual([
      'gas',
      true,
      {target: false, mode: false, away: false},
      null,
      null,
      [],
    ]);
    expect([b.mode, b.away]).toEqual(['off', null]);
  });
});

describe('a tile', () => {
  // mode, English, French
  const TABLE: [string, string, string][] = [
    ['eco', '49° · Eco', '49° · Éco'],
    ['electric', '49° · Electric', '49° · Électrique'],
    ['heat_pump', '49° · Heat pump', '49° · Thermopompe'],
    ['gas', '49° · Gas', '49° · Gaz'],
    ['performance', '49° · Performance', '49° · Performance'],
    ['high_demand', '49° · High demand', '49° · Forte demande'],
    ['off', 'Off', 'Arrêt'],
    ['boost_plus', '49° · Boost plus', '49° · Boost plus'],
  ];
  test.each(TABLE)('%s: %s / %s', (mode, english, french) => {
    const heater = heaterOf(mode);
    const tile = waterHeaterTile(heater, none, en);
    expect(tile.model.state).toBe(english);
    expect(waterHeaterTile(heater, none, fr).model.state).toBe(french);
    expect([tile.model.active, tile.model.acts, tile.model.object, tile.model.tone]).toEqual([
      mode !== 'off',
      true,
      'waterHeater',
      'heat',
    ]);
  });

  test('the temperature in tenths, the French comma; the target when the tank reads none; the mode alone with neither', () => {
    expect(waterHeaterTile(heaterOf('eco', {current: 48.5}), none, en).model.state).toBe('48.5° · Eco');
    expect(waterHeaterTile(heaterOf('eco', {current: 48.5}), none, fr).model.state).toBe('48,5° · Éco');
    expect(waterHeaterTile(heaterOf('eco', {current: null}), none, en).model.state).toBe('50° · Eco');
    expect(waterHeaterTile(heaterOf('eco', {current: null, target: null}), none, en).model.state).toBe('Eco');
  });

  test('a tap opens the controls; unavailable does nothing', () => {
    expect(waterHeaterTile(heaterOf('eco'), none, en).model.hint).toBe('Opens the controls');
    const gone = waterHeaterTile(heaterOf('unavailable'), none, en).model;
    expect([gone.acts, gone.unavailable, gone.active]).toEqual([false, true, false]);
  });

  test('a held command shows at once', () => {
    const heater = heaterOf('eco', {current: null});
    expect(waterHeaterTile(heater, holding(deviceKeys.mode(heater.id), 'electric'), en).model.state).toBe(
      '50° · Electric',
    );
    expect(waterHeaterTile(heater, holding(deviceKeys.temperature(heater.id), 55), en).model.state).toBe('55° · Eco');
    expect(shownWaterHeater(heater, holding(deviceKeys.away(heater.id), true)).away).toBe(true);
    expect(modeWord('heat_pump', en)).toBe('Heat pump');
  });
});

describe('the sheet', () => {
  test('the target within its limits, the modes in words, Away', () => {
    const sheet = waterHeaterSheet(heaterOf('eco'), none, en);
    expect([sheet.heading, sheet.state, sheet.enabled]).toEqual(['X', '49° · Eco', true]);
    expect(sheet.target).toEqual({label: 'Target', value: 50, text: '50°', min: 40, max: 60, marker: 49});
    expect(sheet.modes).toEqual({
      label: 'Mode',
      value: 'eco',
      options: [
        {value: 'eco', label: 'Eco'},
        {value: 'electric', label: 'Electric'},
        {value: 'off', label: 'Off'},
      ],
    });
    expect(sheet.away).toEqual({label: 'Away', line: 'Saves energy while nobody is home', on: false});
    const french = waterHeaterSheet(heaterOf('eco', {away: true}), none, fr);
    expect([
      french.target?.label,
      french.modes?.label,
      french.modes?.options[1].label,
      french.away?.label,
      french.away?.on,
    ]).toEqual(['Consigne', 'Mode', 'Électrique', 'Mode absence', true]);
  });

  test('the slider takes the target to its whole-degree step; the text keeps it as it is', () => {
    const sheet = waterHeaterSheet(heaterOf('eco', {target: 52.5}), none, en);
    expect([sheet.target?.value, sheet.target?.text]).toEqual([53, '52.5°']);
  });

  test('the tank’s own reading is the slider’s marker when it falls on the scale, and none when it does not or is not known', () => {
    expect(waterHeaterSheet(heaterOf('eco', {current: 48.5}), none, en).target?.marker).toBe(48.5);
    expect(waterHeaterSheet(heaterOf('eco', {current: 12}), none, en).target?.marker).toBeNull();
    expect(waterHeaterSheet(heaterOf('eco', {current: 75}), none, en).target?.marker).toBeNull();
    expect(waterHeaterSheet(heaterOf('eco', {current: null}), none, en).target?.marker).toBeNull();
  });

  test('held values: the target, the mode and Away show at once', () => {
    const heater = heaterOf('eco');
    expect(waterHeaterSheet(heater, holding(deviceKeys.temperature(heater.id), 52.5), en).target?.text).toBe('52.5°');
    expect(waterHeaterSheet(heater, holding(deviceKeys.mode(heater.id), 'off'), en).modes?.value).toBe('off');
    expect(waterHeaterSheet(heater, holding(deviceKeys.away(heater.id), true), en).away?.on).toBe(true);
  });

  test('only what it supports: no service, no control; no limits, a default range; unavailable says so', () => {
    const bare = waterHeaterSheet(heaterOf('eco', {can: {target: false, mode: false, away: false}}), none, en);
    expect([bare.target, bare.modes, bare.away]).toEqual([null, null, null]);
    expect(waterHeaterSheet(heaterOf('eco', {target: null}), none, en).target).toBeNull();
    expect(waterHeaterSheet(heaterOf('eco', {modes: []}), none, en).modes).toBeNull();
    expect(waterHeaterSheet(heaterOf('eco', {away: null}), none, en).away).toBeNull();
    const unlimited = waterHeaterSheet(heaterOf('eco', {min: null, max: null}), none, en);
    expect([unlimited.target?.min, unlimited.target?.max]).toEqual([30, 70]);
    const gone = waterHeaterSheet(heaterOf('unavailable'), none, en);
    expect([gone.state, gone.enabled]).toEqual(['Unavailable', false]);
  });
});

// A load controller's tank: no `water_heater` entity, a switch and two sensors on one device. The switch is the water heater, not a plug.
describe('a water heater its switch drives', () => {
  const houseOf = (state: string, watts: string, more: Record<string, ReturnType<typeof entity>> = {}) =>
    fakeHass({
      states: {
        'switch.tank_controller': entity('switch.tank_controller', state, {
          friendly_name: 'Tank',
          icon: 'mdi:power-plug',
        }),
        'sensor.tank_power': entity('sensor.tank_power', watts, {unit_of_measurement: 'W'}),
        'sensor.tank_temperature': entity('sensor.tank_temperature', '41.2', {unit_of_measurement: '°C'}),
        ...more,
      },
      entities: {
        'switch.tank_controller': {entity_id: 'switch.tank_controller', device_id: 'dev_tank', platform: 'hilo'},
        'sensor.tank_power': {entity_id: 'sensor.tank_power', device_id: 'dev_tank', platform: 'hilo'},
        'sensor.tank_temperature': {
          entity_id: 'sensor.tank_temperature',
          device_id: 'dev_tank',
          platform: 'hilo',
        },
      },
      devices: {dev_tank: {id: 'dev_tank', name: 'Tank', area_id: 'garage'}},
    });
  const CONFIG = {
    entities: {water_heater_power: 'sensor.tank_power', water_heater_temperature: 'sensor.tank_temperature'},
  };
  const read = (hass: ReturnType<typeof houseOf>, config: unknown = CONFIG) => {
    const store = storeOf(hass, config);
    return readWaterHeaters(hass, store.config, store.names);
  };

  test('found on the power sensor’s device: in its room, the tank’s temperature, nothing to set; its tile listens to the sensors too', () => {
    const [heater] = read(houseOf('on', '4619'));
    expect([
      heater.id,
      heater.name,
      heater.areaId,
      heater.state,
      heater.current,
      heater.switched,
      heater.heating,
    ]).toEqual(['switch.tank_controller', 'Tank', 'garage', 'on', 41.2, true, true]);
    expect([heater.can, heater.modes, heater.away, heater.target]).toEqual([
      {target: false, mode: false, away: false},
      [],
      null,
      null,
    ]);
    expect(waterHeaterIds([heater])).toEqual([
      'switch.tank_controller',
      'sensor.tank_temperature',
      'sensor.tank_power',
    ]);
  });

  test('without the config naming the tank’s sensors it is a plain switch', () => {
    expect(read(houseOf('on', '0'), {})).toEqual([]);
  });

  // switch state, power in W, English, French, lit
  const TABLE: [string, string, string, string, boolean][] = [
    ['on', '4619', '41.2° · Heating', '41,2° · Chauffe', true],
    ['on', '0', '41.2° · Idle', '41,2° · Au repos', true],
    ['off', '0', 'Off', 'Éteint', false],
  ];
  test.each(TABLE)('%s at %s W: %s / %s', (state, watts, english, french, lit) => {
    const [heater] = read(houseOf(state, watts));
    expect(waterHeaterTile(heater, none, en).model.state).toBe(english);
    expect(waterHeaterTile(heater, none, fr).model.state).toBe(french);
    expect(waterHeaterTile(heater, none, en).model.active).toBe(lit);
  });

  test('with no power sensor it says On; an Off asked for shows at once', () => {
    const heater: WaterHeaterInputs = {...read(houseOf('on', '0'))[0], heating: null};
    expect(waterHeaterTile(heater, none, en).model.state).toBe('41.2° · On');
    expect(waterHeaterTile(heater, holding(deviceKeys.state(heater.id), 'off'), en).model.state).toBe('Off');
  });

  test('its tap opens Energy’s water heater sheet, which the provider names for the device layer', () => {
    expect(ENERGY_WATER_SHEET).toBe(WATER_SHEET);
  });
});
