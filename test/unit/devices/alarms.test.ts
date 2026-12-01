// The alarm panels' rules (spec 31, B8): which alarms are read with their code rules and modes, what each tile says, what asks and with which
// field, and the sheet with only the modes the panel supports, in English and French.
import {describe, expect, test} from 'vitest';
import {
  alarmIds,
  alarmQuestion,
  alarmSheet,
  alarmTile,
  alarmsInArea,
  anyTriggered,
  asks,
  readAlarms,
  shownState,
  stateWord,
  type AlarmInputs,
} from '../../../src/devices/alarms.ts';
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

const alarmOf = (state: string, more: Partial<AlarmInputs> = {}): AlarmInputs => ({
  id: 'alarm_control_panel.x',
  name: 'X',
  areaId: 'hall',
  state,
  available: state !== 'unavailable',
  codeFormat: 'number',
  codeToArm: true,
  modes: ['home', 'away', 'night'],
  ...more,
});

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('the living room’s alarm, disarmed, wants a number to arm and to disarm, and arms home, away and night', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const alarms = readAlarms(fullHouse, store.config, store.names);
    expect(alarms).toEqual([
      {
        id: 'alarm_control_panel.house_alarm',
        name: 'House alarm',
        areaId: 'living_room',
        state: 'disarmed',
        available: true,
        codeFormat: 'number',
        codeToArm: true,
        modes: ['home', 'away', 'night'],
      },
    ]);
    expect(alarmIds(alarms)).toEqual(['alarm_control_panel.house_alarm']);
    expect(alarmsInArea(alarms, 'kitchen')).toEqual([]);
    expect(anyTriggered(alarms)).toBe(false);
    expect(anyTriggered([{...alarms[0], state: 'triggered'}])).toBe(true);
  });

  test('no code: no field; a text code; arming without the code when `code_arm_required` is false; only the modes it supports', () => {
    const panel = (attributes: Record<string, unknown>) => {
      const hass = fakeHass({
        states: {
          'alarm_control_panel.p': entity('alarm_control_panel.p', 'disarmed', {friendly_name: 'P', ...attributes}),
        },
      });
      return readAlarms(hass, storeOf(hass).config, storeOf(hass).names)[0];
    };
    expect(panel({supported_features: 2})).toMatchObject({codeFormat: null, codeToArm: false, modes: ['away']});
    expect(panel({code_format: 'text', supported_features: 5})).toMatchObject({
      codeFormat: 'text',
      codeToArm: true,
      modes: ['home', 'night'],
    });
    expect(panel({code_format: 'number', code_arm_required: false})).toMatchObject({codeToArm: false, modes: []});
  });
});

describe('a tile', () => {
  // state, English, French, tone, active, attention
  const TABLE: [string, string, string, string, boolean, boolean][] = [
    ['disarmed', 'Disarmed', 'Désarmée', 'security', false, false],
    ['armed_home', 'Armed home', 'Armée (maison)', 'security', true, false],
    ['armed_away', 'Armed away', 'Armée (absence)', 'security', true, false],
    ['armed_night', 'Armed night', 'Armée (nuit)', 'security', true, false],
    ['armed_vacation', 'Armed vacation', 'Armée (vacances)', 'security', true, false],
    ['arming', 'Arming', 'Armement', 'security', true, false],
    ['disarming', 'Disarming', 'Désarmement', 'security', false, false],
    ['pending', 'Pending', 'En attente', 'security', false, true],
    ['triggered', 'Triggered', 'Déclenchée', 'bad', false, true],
    ['weird_state', 'Weird state', 'Weird state', 'security', false, false],
  ];
  test.each(TABLE)('%s: %s / %s', (state, english, french, tone, active, attention) => {
    const alarm = alarmOf(state);
    const tile = alarmTile(alarm, none, en);
    expect(tile.model.state).toBe(english);
    expect(alarmTile(alarm, none, fr).model.state).toBe(french);
    expect([tile.model.tone, tile.model.active, tile.model.attention, tile.model.object, tile.model.acts]).toEqual([
      tone,
      active,
      attention,
      'alarm',
      true,
    ]);
  });

  test('a tap opens the controls; unavailable does nothing', () => {
    expect(alarmTile(alarmOf('disarmed'), none, fr).model.hint).toBe('Ouvre les commandes');
    expect(alarmTile(alarmOf('unavailable'), none, en).model).toMatchObject({acts: false, unavailable: true});
  });

  test('a held arm shows Arming, a held disarm Disarming', () => {
    const alarm = alarmOf('disarmed');
    expect(shownState(alarm, holding(deviceKeys.state(alarm.id), 'armed_night'))).toBe('arming');
    const armed = alarmOf('armed_away');
    expect(shownState(armed, holding(deviceKeys.state(armed.id), 'disarmed'))).toBe('disarming');
    expect(shownState(armed, none)).toBe('armed_away');
    expect(stateWord('triggered', en)).toBe('Triggered');
  });
});

describe('what asks', () => {
  test('disarming always; arming only when the panel wants the code', () => {
    expect(asks(alarmOf('armed_away'), 'disarm')).toBe(true);
    expect(asks(alarmOf('armed_away', {codeFormat: null, codeToArm: false}), 'disarm')).toBe(true);
    expect(asks(alarmOf('disarmed'), 'night')).toBe(true);
    expect(asks(alarmOf('disarmed', {codeToArm: false}), 'night')).toBe(false);
  });

  test('a number code: the field and the keypad; the action is the button, the mode in the line', () => {
    const q = alarmQuestion(alarmOf('disarmed', {name: 'House alarm'}), 'night', fr);
    expect(q).toEqual({
      heading: 'Armer House alarm ?',
      line: 'Entrez le code pour l’armer en mode nuit.',
      confirm: 'Armer (nuit)',
      cancel: fr('devices.cancel'),
      codeLabel: 'Code',
      keypad: {label: 'Clavier', clear: 'Effacer', back: 'Effacer le dernier chiffre'},
    });
  });

  test('disarming: a text code has a field and no keypad; no code, no field, and the line says what it does', () => {
    const text = alarmQuestion(alarmOf('armed_home', {codeFormat: 'text'}), 'disarm', en);
    expect([text.heading, text.line, text.confirm, text.codeLabel, text.keypad]).toEqual([
      'Disarm X?',
      'Type the code to disarm it.',
      'Disarm',
      'Code',
      null,
    ]);
    const bare = alarmQuestion(alarmOf('armed_home', {codeFormat: null, codeToArm: false}), 'disarm', en);
    expect([bare.line, bare.codeLabel, bare.keypad]).toEqual(['The house will no longer be watched.', null, null]);
  });
});

describe('the sheet', () => {
  const enabled = (state: string, more: Partial<AlarmInputs> = {}) =>
    alarmSheet(alarmOf(state, more), none, en).actions.map(a => [a.action, a.enabled] as [string, boolean]);

  test('the modes it supports, then Disarm, each enabled when it would do something', () => {
    expect(alarmSheet(alarmOf('disarmed'), none, fr).actions.map(a => a.label)).toEqual([
      'Armer (maison)',
      'Armer (absence)',
      'Armer (nuit)',
      'Désarmer',
    ]);
    expect(enabled('disarmed')).toEqual([
      ['home', true],
      ['away', true],
      ['night', true],
      ['disarm', false],
    ]);
    expect(enabled('armed_night')).toEqual([
      ['home', true],
      ['away', true],
      ['night', false],
      ['disarm', true],
    ]);
    expect(enabled('arming')).toEqual([
      ['home', false],
      ['away', false],
      ['night', false],
      ['disarm', true],
    ]);
    expect(enabled('triggered', {modes: ['away']})).toEqual([
      ['away', true],
      ['disarm', true],
    ]);
  });

  test('its state, triggered or not; unavailable says so and offers nothing', () => {
    expect(alarmSheet(alarmOf('triggered'), none, en)).toMatchObject({
      heading: 'X',
      state: 'Triggered',
      triggered: true,
    });
    expect(alarmSheet(alarmOf('disarmed'), none, en).triggered).toBe(false);
    const gone = alarmSheet(alarmOf('unavailable'), none, en);
    expect([gone.state, gone.actions.every(a => !a.enabled)]).toEqual(['Unavailable', true]);
  });
});
