// The switches' rules (spec 31, B6): which plugs, switches and helpers are read, with their device's power sensor, and what each tile says and
// does, in English and French.
import {describe, expect, test} from 'vitest';
import {
  readSwitches,
  shownSwitch,
  switchIds,
  switchTile,
  switchesInArea,
  type SwitchInputs,
} from '../../../src/devices/switches.ts';
import {deviceKeys} from '../../../src/providers/device-commands.ts';
import type {Overlay} from '../../../src/ui/overlay-store.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {depsOf, fullHouse, storeOf} from '../features/media/support.ts';

const none: Overlay = (_key, current) => current;
const holding =
  (key: string, value: unknown): Overlay =>
  (k, current) =>
    k === key ? (value as typeof current) : current;

const switchOf = (state: string, more: Partial<SwitchInputs> = {}): SwitchInputs => ({
  id: 'switch.x',
  name: 'X',
  areaId: 'hall',
  state,
  available: state !== 'unavailable',
  helper: false,
  icon: null,
  power: null,
  powerId: null,
  ...more,
});

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('the reading-lamp plug with its power sensor and the guest-mode helper; the charger’s switch and the linked lights’ helper are their subjects’', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const switches = readSwitches(fullHouse, store.config, store.names);
    expect(switches.map(s => [s.id, s.areaId, s.state, s.helper, s.power, s.powerId])).toEqual([
      ['switch.reading_lamp_plug', 'living_room', 'on', false, 42, 'sensor.reading_lamp_plug_power'],
      ['input_boolean.guest_mode', 'living_room', 'off', true, null, null],
    ]);
    expect(switchIds(switches)).toEqual([
      'switch.reading_lamp_plug',
      'sensor.reading_lamp_plug_power',
      'input_boolean.guest_mode',
    ]);
    expect(switchesInArea(switches, 'bedroom')).toEqual([]);
  });
});

describe('a tile', () => {
  // state, power, English, French, tap, active
  const TABLE: [string, number | null, string, string, boolean | null, boolean][] = [
    ['on', null, 'On', 'Marche', false, true],
    ['off', null, 'Off', 'Arrêt', true, false],
    ['on', 41.6, 'On · 42 W', 'Marche · 42 W', false, true],
    ['on', 0, 'On', 'Marche', false, true],
    ['off', 12, 'Off', 'Arrêt', true, false],
    ['unavailable', null, 'Unavailable', 'Unavailable', null, false],
    ['unknown', null, 'Unknown', 'Unknown', null, false],
  ];
  test.each(TABLE)('%s at %s W: %s / %s', (state, power, english, french, tap, active) => {
    const s = switchOf(state, {power});
    const tile = switchTile(s, none, en);
    expect(tile.model.state).toBe(english);
    expect(switchTile(s, none, fr).model.state).toBe(french);
    expect([tile.tap, tile.model.active, tile.model.acts]).toEqual([tap, active, tap !== null]);
    expect(tile.model.tone).toBe('energy');
  });

  test('a plug draws the plug; a lamp or a fan icon draws that; a helper draws its check and says Toggle', () => {
    expect(switchTile(switchOf('on'), none, en).model.object).toBe('plug');
    expect(switchTile(switchOf('on', {icon: 'mdi:floor-lamp'}), none, en).model.object).toBe('lamp');
    expect(switchTile(switchOf('on', {icon: 'mdi:fan'}), none, en).model.object).toBe('fan');
    const helper = switchTile(switchOf('off', {helper: true}), none, fr).model;
    expect([helper.object, helper.icon, helper.kind]).toEqual([undefined, 'check', 'Bascule']);
    expect(switchTile(switchOf('on'), none, en).model.kind).toBeUndefined();
  });

  test('a held tap shows at once', () => {
    const s = switchOf('off');
    const held = holding(deviceKeys.state(s.id), 'on');
    expect(shownSwitch(s, held)).toBe('on');
    expect(switchTile(s, held, en)).toMatchObject({tap: false, model: {state: 'On', active: true}});
  });
});
