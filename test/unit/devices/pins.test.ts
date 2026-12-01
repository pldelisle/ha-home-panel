// The pinned sensors' rules (spec 31, B14): which pins are read and where they show, what each figure tile says, the sparkline a numeric sensor with statistics draws
// and the ones that draw none, and that a pin claims nothing, in English and French.
import {describe, expect, test} from 'vitest';
import {registriesOf} from '../../../src/core/registry.ts';
import {
  figureText,
  numericPins,
  pinAreas,
  pinIds,
  pinSpark,
  pinTile,
  pinsInArea,
  pinsOnHome,
  readPins,
  SPARK_BOX,
  SPARK_WINDOW_MS,
  type PinInputs,
} from '../../../src/devices/pins.ts';
import {DEVICE_KINDS, entityKinds} from '../../../src/providers/entity-kinds.ts';
import {FULL_CFG, PINS_CFG} from '../../e2e/houses.ts';
import {entity, fakeHass} from '../fake-hass.ts';
import {NOW, depsOf, fullHouse, storeOf} from '../features/media/support.ts';

const en = depsOf(fullHouse, 'en');
const fr = depsOf(fullHouse, 'fr');

const pinOf = (more: Partial<PinInputs> = {}): PinInputs => ({
  key: '0:sensor.x',
  id: 'sensor.x',
  name: 'X',
  areaId: null,
  icon: 'flow',
  state: '21.4',
  available: true,
  value: 21.4,
  unit: '°C',
  deviceClass: '',
  ...more,
});

describe('the test house', () => {
  const store = storeOf(fullHouse, PINS_CFG);
  const pins = readPins(fullHouse, store.config, store.names);

  test('the four pins, in the config’s order, with their rooms, names, readings and icons', () => {
    expect(pins.map(p => [p.key, p.areaId, p.name, p.icon, p.state, p.value, p.unit, p.available])).toEqual([
      ['0:sensor.house_power', null, 'Grid', 'flow', '3240', 3240, 'W', true],
      ['1:sensor.charger_status', null, 'charger status', 'flow', 'Charging', null, '', true],
      ['2:sensor.water_heater_temperature', 'office', 'Tank', 'flow', '50', 50, '°C', true],
      ['3:sensor.fordpass_test_elvehplug', 'office', 'Plug', 'bolt', 'CONNECTED', null, '', true],
    ]);
  });

  test('Home has the first two and the office the others; the office is a room of the Devices subject', () => {
    expect(pinsOnHome(pins).map(p => p.id)).toEqual(['sensor.house_power', 'sensor.charger_status']);
    expect(pinsInArea(pins, 'office').map(p => p.id)).toEqual([
      'sensor.water_heater_temperature',
      'sensor.fordpass_test_elvehplug',
    ]);
    expect(pinsInArea(pins, 'kitchen')).toEqual([]);
    expect(pinAreas(pins)).toEqual(['office']);
    expect(pinIds(pins)).toHaveLength(4);
    expect(numericPins(pins).map(p => p.id)).toEqual(['sensor.house_power', 'sensor.water_heater_temperature']);
  });

  test('a house with no pins has none', () => {
    const plain = storeOf(fullHouse, FULL_CFG);
    expect(readPins(fullHouse, plain.config, plain.names)).toEqual([]);
  });
});

describe('what the config gives and what the house lacks', () => {
  const hass = fakeHass({
    states: {
      'sensor.a': entity('sensor.a', ' 12 ', {friendly_name: 'Alpha', unit_of_measurement: 'W', device_class: 'power'}),
      'sensor.b': entity('sensor.b', 'unavailable', {device_class: 'temperature'}),
      'sensor.c': entity('sensor.c', '2026-11-30T10:00:00+00:00', {device_class: 'timestamp'}),
      'sensor.d': entity('sensor.d', '', {device_class: 'humidity'}),
      'sensor.e': entity('sensor.e', '1.5e3', {device_class: 'pm25'}),
    },
    areas: {hall: {area_id: 'hall', name: 'Hall'}},
  });
  const config = {
    pins: [
      {entity: 'sensor.a', room: 'hall', name: null, icon: 'moon'},
      {entity: 'sensor.a', room: 'nowhere', name: ' Two ', icon: 'not-an-icon'},
      {entity: 'sensor.b', room: null, name: null, icon: null},
      {entity: 'sensor.c', room: null, name: null, icon: null},
      {entity: 'sensor.d', room: null, name: null, icon: null},
      {entity: 'sensor.e', room: null, name: null, icon: null},
      {entity: 'sensor.gone', room: null, name: null, icon: null},
    ],
  };
  const pins = readPins(hass, config, storeOf(hass, {}).names);

  test('a room the house has is the pin’s; a room it lacks sends the pin to Home', () => {
    expect(pins.map(p => p.areaId)).toEqual(['hall', null, null, null, null, null, null]);
  });

  test('the name is the config’s, else the resolver’s; two pins of one sensor have their own keys', () => {
    expect(pins.map(p => [p.key, p.name])).toEqual([
      ['0:sensor.a', 'Alpha'],
      ['1:sensor.a', ' Two '],
      ['2:sensor.b', 'sensor.b'],
      ['3:sensor.c', 'sensor.c'],
      ['4:sensor.d', 'sensor.d'],
      ['5:sensor.e', 'sensor.e'],
      ['6:sensor.gone', 'sensor.gone'],
    ]);
  });

  test('the icon is the config’s when the kit draws it, else the class’s, else the flow’s', () => {
    expect(pins.map(p => p.icon)).toEqual(['moon', 'bolt', 'therm', 'clock', 'hum', 'aq', 'flow']);
  });

  test('only a state that is wholly a number is one: a date, an exponent, an empty state and a sensor that is out are not', () => {
    expect(pins.map(p => p.value)).toEqual([12, 12, null, null, null, null, null]);
    expect(pins.map(p => p.available)).toEqual([true, true, false, true, true, true, false]);
  });

  test('a sensor the house lacks is a pin that is unavailable, with no state', () => {
    expect(pins[6]).toMatchObject({state: '', available: false, value: null, unit: ''});
  });

  test('before the house has areas, every room is Home’s', () => {
    const bare = fakeHass({states: hass.states});
    const [first] = readPins(bare, config, storeOf(bare, {}).names);
    expect(first.areaId).toBeNull();
  });
});

describe('the figure with its unit', () => {
  test.each([
    ['en', 3240, 'W', '3,240\u00a0W'],
    ['en', 21.4, '°C', '21.4°C'],
    ['en', 21.456, '°F', '21.46°F'],
    ['en', 45, '%', '45%'],
    ['en', 7, '', '7'],
    ['en', 0.5, 'kWh', '0.5\u00a0kWh'],
    ['fr', 3240, 'W', '3 240 W'],
    ['fr', 21.4, '°C', '21,4 °C'],
    ['fr', 45, '%', '45 %'],
    ['fr', 7, '', '7'],
  ] as const)('%s: %s %s reads %s', (language, value, unit, expected) => {
    const {t, fmt} = language === 'en' ? en : fr;
    expect(figureText(value, unit, fmt, t)).toBe(expected);
  });
});

describe('the tile', () => {
  test('a number says its figure and unit large, under its name, with the sensor kind', () => {
    expect(pinTile(pinOf(), en.fmt, en.t)).toEqual({
      key: '0:sensor.x',
      model: {
        kind: 'Sensor',
        name: 'X',
        state: '21.4°C',
        tone: 'neutral',
        icon: 'flow',
        unavailable: false,
      },
    });
  });

  test('in French, the kind, the decimal comma and the space before the unit', () => {
    const {model} = pinTile(pinOf({name: 'Réservoir'}), fr.fmt, fr.t);
    expect([model.kind, model.name, model.state]).toEqual(['Capteur', 'Réservoir', '21,4 °C']);
  });

  test('a word is said as it is, and carries no unit', () => {
    const {model} = pinTile(pinOf({state: 'Charging', value: null, unit: ''}), en.fmt, en.t);
    expect(model.state).toBe('Charging');
  });

  test.each([
    ['en', 'timestamp', '2026-11-07T16:07:00+00:00', 'Nov 7, 11:07 am'],
    ['fr', 'timestamp', '2026-11-07T16:07:00+00:00', '7 nov., 11 h 07'],
    ['en', 'date', '2026-11-07', 'Nov 7'],
    ['fr', 'date', '2026-11-07', '7 nov.'],
    ['en', 'timestamp', 'not a date', 'not a date'],
    ['en', 'enum', '2026-11-07', '2026-11-07'],
  ] as const)('%s: a %s sensor saying %s reads %s', (language, deviceClass, state, expected) => {
    const {t, fmt} = language === 'en' ? en : fr;
    const {model} = pinTile(pinOf({state, value: null, unit: '', deviceClass}), fmt, t);
    expect(model.state.replace(/[\u00a0\u202f]/g, ' ')).toBe(expected);
  });

  test('a timestamp sensor that is out says what Home Assistant says', () => {
    const {model} = pinTile(
      pinOf({state: 'unavailable', value: null, available: false, deviceClass: 'timestamp'}),
      en.fmt,
      en.t,
    );
    expect(model.state).toBe('unavailable');
  });

  test('a sensor that is out is unavailable, for the tile to say so', () => {
    const {model} = pinTile(pinOf({state: 'unavailable', value: null, available: false}), en.fmt, en.t);
    expect(model.unavailable).toBe(true);
  });
});

describe('the sparkline', () => {
  const now = NOW;
  const HOUR = 36e5;
  /** An hourly row whose middle is `hoursAgo` hours before now. */
  const row = (hoursAgo: number, mean: number | null, more: object = {}) => ({
    start: now - (hoursAgo + 0.5) * HOUR,
    end: now - (hoursAgo - 0.5) * HOUR,
    mean,
    ...more,
  });
  const day = [20, 18, 15, 12, 6, 3, 1].map((hours, i) => row(hours, [18, 17, 19, 22, 21, 20, 23][i]));

  test('a numeric sensor with statistics draws a line, its soft fill and a label', () => {
    const spark = pinSpark(pinOf(), day, now, en.t);
    expect(spark?.label).toBe('Last 24 hours');
    expect(spark?.line).toMatch(/^M[\d.]+,[\d.]+(C[\d., ]+)+$/);
    // the line runs from the left of the first reading to the right of the last, and the fill closes it down to the baseline
    expect(spark?.area.startsWith(spark.line)).toBe(true);
    expect(spark?.area.endsWith(`,${SPARK_BOX.height}Z`)).toBe(true);
    expect(spark?.area.match(/L[\d.]+,26/g)).toHaveLength(2);
  });

  test('the same in French', () => {
    expect(pinSpark(pinOf(), day, now, fr.t)?.label).toBe('Dernières 24 heures');
  });

  test('the highest reading is at the top of the box and the lowest at the bottom, padded', () => {
    const [low, high] = [row(20, 10), row(10, 30)];
    const spark = pinSpark(pinOf(), [low, high], now, en.t);
    const ys = [...(spark?.line.matchAll(/,([\d.]+)/g) ?? [])].map(m => Number(m[1]));
    expect([Math.max(...ys), Math.min(...ys)]).toEqual([SPARK_BOX.height - SPARK_BOX.pad, SPARK_BOX.pad]);
  });

  test('a sensor that does not change is a line across the middle', () => {
    const spark = pinSpark(pinOf(), [row(5, 7), row(4, 7), row(3, 7)], now, en.t);
    expect([...(spark?.line.matchAll(/,([\d.]+)/g) ?? [])].map(m => m[1])).toEqual(Array(7).fill('13'));
  });

  test('the counting sensor’s rows have a state and no mean', () => {
    const rows = [row(5, null, {state: 100}), row(4, null, {state: 120})];
    expect(pinSpark(pinOf(), rows, now, en.t)).not.toBeNull();
  });

  test('rows come in any order and twice: the line is drawn once through each hour', () => {
    const shuffled = [day[3], day[0], day[3], ...day.slice(1, 3), ...day.slice(4)];
    expect(pinSpark(pinOf(), shuffled, now, en.t)).toEqual(pinSpark(pinOf(), day, now, en.t));
  });

  test('a row older than the window, one after now, and one with no number are left out', () => {
    const old = row(24.6, 99);
    const ahead = row(-1, 99);
    const empty = row(2, null);
    const nan = row(2.5, Number.NaN);
    expect(pinSpark(pinOf(), [...day, old, ahead, empty, nan], now, en.t)).toEqual(pinSpark(pinOf(), day, now, en.t));
  });

  test('a row at the window’s edges is in: the line starts and ends in the box', () => {
    const edge = [
      {start: now - SPARK_WINDOW_MS, end: now - SPARK_WINDOW_MS, mean: 1},
      {start: now, end: now, mean: 2},
    ];
    expect(pinSpark(pinOf(), edge, now, en.t)).not.toBeNull();
  });

  test('no line for a word, for a sensor that is out, for no rows, for one row, or before the history came', () => {
    expect(pinSpark(pinOf({value: null, state: 'Charging'}), day, now, en.t)).toBeNull();
    expect(pinSpark(pinOf({value: null, available: false}), day, now, en.t)).toBeNull();
    expect(pinSpark(pinOf(), [], now, en.t)).toBeNull();
    expect(pinSpark(pinOf(), [day[0]], now, en.t)).toBeNull();
    expect(pinSpark(pinOf(), undefined, now, en.t)).toBeNull();
  });
});

describe('a pin claims nothing', () => {
  test('a pinned battery is still counted as a battery by entity-kinds, and every other kind is as it was', () => {
    const battery = 'sensor.front_door_lock_battery';
    const plain = storeOf(fullHouse, FULL_CFG);
    const pinned = storeOf(fullHouse, {...FULL_CFG, pins: [{entity: battery}, {entity: 'sensor.house_power'}]});
    const kinds = (store: typeof plain) => {
      const counted = entityKinds(fullHouse.states, registriesOf(fullHouse), store.config);
      return Object.fromEntries(DEVICE_KINDS.map(kind => [kind, counted[kind].map(e => e.id)]));
    };
    expect(pinned.config.pins.map(p => p.entity)).toEqual([battery, 'sensor.house_power']);
    expect(kinds(pinned).battery).toContain(battery);
    expect(kinds(pinned)).toEqual(kinds(plain));
    // and the pin reads it as a figure, whatever else shows it
    expect(readPins(fullHouse, pinned.config, pinned.names).map(p => p.id)).toEqual([battery, 'sensor.house_power']);
  });
});
