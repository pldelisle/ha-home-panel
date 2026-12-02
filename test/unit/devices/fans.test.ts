// The fans' rules (spec 31, B6): which fans are read, what each tile says and does, the speed rounded to the fan's step, and the sheet with
// only the controls the fan supports, in English and French.
import {describe, expect, test} from 'vitest';
import {
  fanIds,
  fanSheet,
  fanTile,
  fansInArea,
  readFans,
  snapSpeed,
  speedDetents,
  type FanInputs,
} from '../../../src/devices/fans.ts';
import {deviceKeys} from '../../../src/providers/device-commands.ts';
import type {Overlay} from '../../../src/ui/overlay-store.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {depsOf, fullHouse, storeOf} from '../features/media/support.ts';

const none: Overlay = (_key, current) => current;
const holding =
  (key: string, value: unknown): Overlay =>
  (k, current) =>
    k === key ? (value as typeof current) : current;

const ALL = {speed: true, oscillate: true, direction: true, preset: true};
const NOTHING = {speed: false, oscillate: false, direction: false, preset: false};
const fanOf = (state: string, more: Partial<FanInputs> = {}): FanInputs => ({
  id: 'fan.x',
  name: 'X',
  areaId: 'hall',
  state,
  available: state !== 'unavailable',
  percentage: null,
  step: 1,
  preset: null,
  presets: [],
  oscillating: null,
  direction: null,
  can: ALL,
  ...more,
});

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('the bedroom’s ceiling fan with its speed, its presets, its oscillation and its direction; the purifier’s fan is Air’s', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const fans = readFans(fullHouse, store.config, store.names);
    expect(
      fans.map(f => [f.id, f.areaId, f.state, f.percentage, f.step, f.presets, f.oscillating, f.direction]),
    ).toEqual([['fan.bedroom_ceiling_fan', 'bedroom', 'on', 60, 20, ['breeze', 'sleep'], false, 'forward']]);
    expect(fans[0].can).toEqual(ALL);
    expect(fanIds(fans)).toEqual(['fan.bedroom_ceiling_fan']);
    expect(fansInArea(fans, 'living_room')).toEqual([]);
  });
});

describe('a tile', () => {
  // state, percentage, preset, English, French, tap, level
  const TABLE: [string, number | null, string | null, string, string, boolean | null, number | undefined][] = [
    ['off', 60, null, 'Off', 'Arrêt', true, 0],
    ['on', 60, null, '60%', '60%', false, 0.6],
    ['on', 0, 'sleep', 'Sleep', 'Sleep', false, 0],
    ['on', null, 'quiet_night', 'Quiet night', 'Quiet night', false, 0],
    ['on', null, null, 'On', 'Marche', false, 0],
    ['unavailable', null, null, 'Unavailable', 'Unavailable', null, 0],
  ];
  test.each(TABLE)('%s %s %s: %s / %s', (state, percentage, preset, english, french, tap, level) => {
    const fan = fanOf(state, {percentage, preset});
    const tile = fanTile(fan, none, en);
    expect(tile.model.state).toBe(english);
    expect(fanTile(fan, none, fr).model.state).toBe(french);
    expect([tile.tap, tile.model.level, tile.model.active]).toEqual([tap, level, state === 'on']);
    expect([tile.model.tone, tile.model.object]).toEqual(['air', 'fan']);
  });

  test('a fan with no speed has no level and no slide; an unavailable one does not slide', () => {
    const plain = fanTile(fanOf('on', {can: NOTHING}), none, en).model;
    expect([plain.level, plain.slide]).toEqual([undefined, false]);
    expect(fanTile(fanOf('unavailable'), none, en).model.slide).toBe(false);
    expect(fanTile(fanOf('off'), none, en).model.slide).toBe(true);
  });

  test('a held speed and a held state show at once', () => {
    const fan = fanOf('on', {percentage: 20});
    expect(fanTile(fan, holding(deviceKeys.percentage(fan.id), 80), en).model.state).toBe('80%');
    expect(fanTile(fan, holding(deviceKeys.state(fan.id), 'off'), en)).toMatchObject({
      tap: true,
      model: {state: 'Off'},
    });
  });
});

describe('the speed', () => {
  test.each([
    [47, 33.333, 33],
    [60, 20, 60],
    [55, 20, 60],
    [130, 1, 100],
    [-5, 1, 0],
    [42, 0, 42],
  ])('%s with a step of %s asks for %s', (asked, step, sent) => {
    expect(snapSpeed(fanOf('on', {step}), asked)).toBe(sent);
  });
});

describe('the speed slider’s detents', () => {
  test.each([
    [33.333, 33.333],
    [20, 20],
    [1, 10],
    [0.5, 10],
    [0, 10],
  ])('a step of %s ticks every %s', (step, detents) => {
    expect(speedDetents(fanOf('on', {step}))).toBe(detents);
    expect(fanSheet(fanOf('on', {step}), none, en).speed?.detents).toBe(detents);
  });
});

describe('the sheet', () => {
  test('the switch, the speed, the presets, the oscillation and the direction, in French', () => {
    const fan = fanOf('on', {
      percentage: 60,
      step: 20,
      presets: ['breeze', 'sleep'],
      oscillating: false,
      direction: 'forward',
    });
    const sheet = fanSheet(fan, none, fr);
    expect([sheet.heading, sheet.state, sheet.on, sheet.enabled]).toEqual(['X', '60%', true, true]);
    expect(sheet.speed).toEqual({label: 'Vitesse', value: 60, step: 20, detents: 20});
    expect(sheet.presets).toEqual({
      label: 'Mode',
      value: null,
      options: [
        {value: 'breeze', label: 'Breeze'},
        {value: 'sleep', label: 'Sleep'},
      ],
    });
    expect(sheet.oscillate).toEqual({label: 'Oscillation', line: 'Tourne d’un côté à l’autre', on: false});
    expect(sheet.direction?.options.map(o => o.label)).toEqual(['Avant', 'Arrière']);
    expect(sheet.direction?.value).toBe('forward');
  });

  test('each control only when supported; an off fan’s speed is 0', () => {
    const sheet = fanSheet(
      fanOf('off', {percentage: 60, presets: ['sleep'], oscillating: true, direction: 'reverse', can: NOTHING}),
      none,
      en,
    );
    expect([sheet.speed, sheet.presets, sheet.oscillate, sheet.direction]).toEqual([null, null, null, null]);
    const off = fanSheet(fanOf('off', {percentage: 60}), none, en);
    expect([off.state, off.speed?.value, off.presets, off.oscillate, off.direction]).toEqual([
      'Off',
      0,
      null,
      null,
      null,
    ]);
  });

  test('a held oscillation and direction show at once', () => {
    const fan = fanOf('on', {oscillating: false, direction: 'forward'});
    expect(fanSheet(fan, holding(deviceKeys.oscillating(fan.id), true), en).oscillate?.on).toBe(true);
    expect(fanSheet(fan, holding(deviceKeys.direction(fan.id), 'reverse'), en).direction?.value).toBe('reverse');
  });

  test('unavailable: disabled, the sheet says so', () => {
    const sheet = fanSheet(fanOf('unavailable'), none, en);
    expect([sheet.enabled, sheet.state, sheet.speed?.value]).toEqual([false, 'Unavailable', 0]);
  });
});
