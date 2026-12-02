// The humidifiers' rules (spec 31, B9): which humidifiers are read with their limits, modes and the room's humidity, what each tile says (Off or the
// target), and the sheet with only the controls the humidifier supports, in English and French.
import {describe, expect, test} from 'vitest';
import {
  humidifierIds,
  humidifierSheet,
  humidifierTile,
  modeWord,
  humidifiersInArea,
  readHumidifiers,
  shownHumidifier,
  snapTarget,
  type HumidifierInputs,
} from '../../../src/devices/humidifiers.ts';
import {deviceKeys} from '../../../src/providers/device-commands.ts';
import type {Overlay} from '../../../src/ui/overlay-store.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {entity, fakeHass} from '../fake-hass.ts';
import {depsOf, fullHouse, storeOf} from '../features/media/support.ts';

const none: Overlay = (_key, current) => current;
const holding =
  (key: string, value: unknown): Overlay =>
  (k, current) =>
    k === key ? (value as typeof current) : current;

const humidifierOf = (state: string, more: Partial<HumidifierInputs> = {}): HumidifierInputs => ({
  id: 'humidifier.x',
  name: 'X',
  areaId: 'hall',
  dry: false,
  state,
  available: state !== 'unavailable',
  target: 45,
  min: 30,
  max: 70,
  mode: 'normal',
  modes: ['normal', 'eco', 'sleep'],
  room: null,
  roomIds: [],
  can: {modes: true},
  ...more,
});

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('the bedroom’s humidifier, with its limits, its modes and the humidity it reads itself', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const humidifiers = readHumidifiers(fullHouse, store.config, store.names);
    expect(humidifiers.map(h => [h.id, h.areaId, h.state, h.target, h.min, h.max, h.mode, h.room, h.dry])).toEqual([
      ['humidifier.bedroom_humidifier', 'bedroom', 'on', 45, 30, 70, 'normal', 38, false],
    ]);
    expect(humidifiers[0].modes).toEqual(['normal', 'eco', 'sleep']);
    expect(humidifiers[0].can).toEqual({modes: true});
    expect(humidifierIds(humidifiers)).toEqual(['humidifier.bedroom_humidifier']);
    expect(humidifiersInArea(humidifiers, 'bedroom')).toHaveLength(1);
    expect(humidifiersInArea(humidifiers, 'office')).toEqual([]);
  });

  test('a house with none reads none', () => {
    const hass = fakeHass({states: {}});
    const store = storeOf(hass, {});
    expect(readHumidifiers(hass, store.config, store.names)).toEqual([]);
  });
});

describe('the room’s humidity', () => {
  // the room's purifiers' mean (what Air's header says) wins over the humidifier's own reading
  const house = fakeHass({
    states: {
      'humidifier.den': entity('humidifier.den', 'on', {
        humidity: 50,
        current_humidity: 20,
        device_class: 'dehumidifier',
        supported_features: 0,
      }),
      'fan.den_purifier': entity('fan.den_purifier', 'on', {}),
      'sensor.den_purifier_humidity': entity('sensor.den_purifier_humidity', '44', {}),
      'humidifier.loose': entity('humidifier.loose', 'off', {}),
    },
    entities: {
      'humidifier.den': {entity_id: 'humidifier.den', device_id: 'dh'},
      'fan.den_purifier': {entity_id: 'fan.den_purifier', device_id: 'air', platform: 'mila'},
      'sensor.den_purifier_humidity': {entity_id: 'sensor.den_purifier_humidity', device_id: 'air', platform: 'mila'},
      'humidifier.loose': {entity_id: 'humidifier.loose'},
    },
    devices: {
      dh: {id: 'dh', area_id: 'den', name: 'Den dehumidifier'},
      air: {id: 'air', area_id: 'den', name: 'Den air'},
    },
    areas: {den: {area_id: 'den', name: 'Den'}},
  });
  const store = storeOf(house, {});
  const [den, loose] = readHumidifiers(house, store.config, store.names);

  test('read from the purifiers in its area, and their sensor is one of the ids it listens to', () => {
    expect([den.room, den.roomIds, den.dry, den.can.modes]).toEqual([
      44,
      ['sensor.den_purifier_humidity'],
      true,
      false,
    ]);
    expect(humidifierIds([den])).toEqual(['humidifier.den', 'sensor.den_purifier_humidity']);
  });

  test('a humidifier with no area, no limits and no reading has none', () => {
    expect([loose.areaId, loose.room, loose.target, loose.min, loose.max, loose.modes]).toEqual([
      null,
      null,
      null,
      0,
      100,
      [],
    ]);
  });
});

describe('a tile', () => {
  // state, target, English, French, active, level
  const TABLE: [string, number | null, string, string, boolean, number | undefined][] = [
    ['on', 45, '45%', '45 %', true, 0.45],
    ['on', null, 'On', 'Marche', true, undefined],
    ['off', 45, 'Off', 'Arrêt', false, 0],
    ['off', null, 'Off', 'Arrêt', false, undefined],
    ['standby', 45, 'Standby', 'Standby', false, 0],
  ];
  test.each(TABLE)('%s %s: %s / %s', (state, target, english, french, active, level) => {
    const humidifier = humidifierOf(state, {target});
    const tile = humidifierTile(humidifier, none, en);
    expect(tile.model.state).toBe(english);
    expect(humidifierTile(humidifier, none, fr).model.state).toBe(french);
    expect([tile.model.active, tile.model.level, tile.model.icon, tile.model.tone]).toEqual([
      active,
      level,
      'hum',
      'air',
    ]);
  });

  test('a tap turns it on or off; a slide when it has a target; a state it does not know does nothing', () => {
    expect(humidifierTile(humidifierOf('on'), none, en)).toMatchObject({tap: false, model: {acts: true, slide: true}});
    expect(humidifierTile(humidifierOf('off'), none, en)).toMatchObject({tap: true, model: {acts: true, slide: false}});
    expect(humidifierTile(humidifierOf('on', {target: null}), none, en)).toMatchObject({model: {slide: false}});
    expect(humidifierTile(humidifierOf('standby'), none, en)).toMatchObject({tap: null, model: {acts: false}});
    const gone = humidifierTile(humidifierOf('unavailable'), none, en);
    expect([gone.tap, gone.model.acts, gone.model.slide, gone.model.unavailable]).toEqual([null, false, false, true]);
  });

  test('the room’s humidity on the kind line, with the kind’s own word; none, the word alone', () => {
    expect(humidifierTile(humidifierOf('on', {room: 38.4}), none, en).model.kind).toBe('Humidifier · 38% in the room');
    expect(humidifierTile(humidifierOf('on', {room: 38.4, dry: true}), none, fr).model.kind).toBe(
      'Déshumidificateur · 38 % dans la pièce',
    );
    expect(humidifierTile(humidifierOf('on'), none, en).model.kind).toBe('Humidifier');
    expect(humidifierTile(humidifierOf('on', {dry: true}), none, en).model.kind).toBe('Dehumidifier');
  });

  test('a held command shows at once', () => {
    const humidifier = humidifierOf('off');
    const held = holding(deviceKeys.state(humidifier.id), 'on');
    expect(shownHumidifier(humidifier, held).state).toBe('on');
    expect(humidifierTile(humidifier, held, en).model.state).toBe('45%');
    expect(humidifierTile(humidifier, holding(deviceKeys.humidity(humidifier.id), 60), en).model.state).toBe('Off');
    expect(humidifierTile(humidifierOf('on'), holding(deviceKeys.humidity('humidifier.x'), 60), en).model.level).toBe(
      0.6,
    );
  });

  test('a target is whole and kept within the humidifier’s own limits', () => {
    const humidifier = humidifierOf('on');
    expect([5, 44.6, 99].map(n => snapTarget(humidifier, n))).toEqual([30, 45, 70]);
  });
});

describe('a mode in words', () => {
  // HA's standard mode, English, French
  const MODES: [string, string, string][] = [
    ['normal', 'Normal', 'Normal'],
    ['eco', 'Eco', 'Éco'],
    ['away', 'Away', 'Absence'],
    ['boost', 'Boost', 'Turbo'],
    ['comfort', 'Comfort', 'Confort'],
    ['home', 'Home', 'Maison'],
    ['sleep', 'Sleep', 'Sommeil'],
    ['auto', 'Auto', 'Auto'],
    ['baby', 'Baby', 'Bébé'],
  ];
  test.each(MODES)('%s: %s / %s', (mode, english, french) => {
    expect(modeWord(mode, en)).toBe(english);
    expect(modeWord(mode, fr)).toBe(french);
  });

  test('a mode the integration names itself is sentence-cased, in both languages', () => {
    expect(modeWord('auto_eco', en)).toBe('Auto eco');
    expect(modeWord('auto_eco', fr)).toBe('Auto eco');
  });
});

describe('the sheet', () => {
  test('the switch, the target within its limits, the modes in sentence case, the room’s humidity', () => {
    const humidifier = humidifierOf('on', {modes: ['normal', 'auto_eco'], room: 38});
    const sheet = humidifierSheet(humidifier, holding(deviceKeys.mode(humidifier.id), 'auto_eco'), en);
    expect([sheet.heading, sheet.state, sheet.on, sheet.enabled, sheet.room]).toEqual([
      'X',
      '45%',
      true,
      true,
      'Humidity in the room: 38%',
    ]);
    expect(sheet.target).toEqual({label: 'Target', value: 45, text: '45%', min: 30, max: 70, marker: 38});
    expect(sheet.modes).toEqual({
      label: 'Mode',
      value: 'auto_eco',
      options: [
        {value: 'normal', label: 'Normal'},
        {value: 'auto_eco', label: 'Auto eco'},
      ],
    });
    const french = humidifierSheet(humidifierOf('off', {room: 38}), none, fr);
    expect([french.state, french.target?.label, french.modes?.label, french.room]).toEqual([
      'Arrêt',
      'Consigne',
      'Mode',
      'Humidité de la pièce : 38 %',
    ]);
  });

  test('the room’s humidity is the slider’s marker when it falls on the scale, and none when it does not or is not known', () => {
    expect(humidifierSheet(humidifierOf('on', {room: 38}), none, en).target?.marker).toBe(38);
    expect(humidifierSheet(humidifierOf('on', {room: 20}), none, en).target?.marker).toBeNull();
    expect(humidifierSheet(humidifierOf('on', {room: 80}), none, en).target?.marker).toBeNull();
    expect(humidifierSheet(humidifierOf('on', {room: null}), none, en).target?.marker).toBeNull();
  });

  test('only what it supports: no modes service, no list, no target, no reading; unavailable says so', () => {
    expect(humidifierSheet(humidifierOf('on', {can: {modes: false}}), none, en).modes).toBeNull();
    expect(humidifierSheet(humidifierOf('on', {modes: []}), none, en).modes).toBeNull();
    const bare = humidifierSheet(humidifierOf('on', {target: null}), none, en);
    expect([bare.target, bare.room, bare.state]).toEqual([null, null, 'On']);
    const gone = humidifierSheet(humidifierOf('unavailable'), none, en);
    expect([gone.state, gone.enabled]).toEqual(['Unavailable', false]);
  });
});
