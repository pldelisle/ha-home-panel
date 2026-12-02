// The timers' rules (spec 31, B10): which timers are read, the time left from `finishes_at` at a fixed `now`, what each tile says and does, and the sheet with
// the buttons that would do something, in English and French. The model reads no clock, so every test passes its own `now`.
import {describe, expect, test} from 'vitest';
import {
  clockFace,
  isCounting,
  readTimers,
  secondsLeft,
  shownState,
  spanSeconds,
  stateWord,
  timerIds,
  timerSheet,
  timerTile,
  timersInArea,
  type TimerInputs,
} from '../../../src/devices/timers.ts';
import {deviceKeys} from '../../../src/providers/device-commands.ts';
import type {Overlay} from '../../../src/ui/overlay-store.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {REFERENCE_MS} from '../../houses/clock.mjs';
import {entity, fakeHass} from '../fake-hass.ts';
import {depsOf, fullHouse, storeOf} from '../features/media/support.ts';

const none: Overlay = (_key, current) => current;
const holding =
  (key: string, value: unknown): Overlay =>
  (k, current) =>
    k === key ? (value as typeof current) : current;

/** The fixed instant every test counts from. */
const NOW = REFERENCE_MS;
const SECOND = 1000;
const MINUTE = 60 * SECOND;

const timerOf = (state: string, more: Partial<TimerInputs> = {}): TimerInputs => ({
  id: 'timer.x',
  name: 'X',
  areaId: 'kitchen',
  state,
  available: state !== 'unavailable',
  finishesAt: null,
  remaining: null,
  duration: 600,
  ...more,
});
/** A running timer that ends `ms` after NOW. */
const running = (ms: number, more: Partial<TimerInputs> = {}): TimerInputs =>
  timerOf('active', {finishesAt: NOW + ms, ...more});

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('the kitchen’s timer is running with six of its ten minutes left', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const timers = readTimers(fullHouse, store.config, store.names);
    expect(timers.map(x => [x.id, x.name, x.areaId, x.state, x.available, x.duration, x.remaining])).toEqual([
      ['timer.kitchen_timer', 'Kitchen timer', 'kitchen', 'active', true, 600, 600],
    ]);
    expect(timers[0].finishesAt).toBe(NOW + 6 * MINUTE);
    expect(timerTile(timers[0], none, en, NOW).model.state).toBe('6:00');
    expect(timerIds(timers)).toEqual(['timer.kitchen_timer']);
    expect(timersInArea(timers, 'kitchen')).toHaveLength(1);
    expect(timersInArea(timers, 'office')).toEqual([]);
  });

  test('a paused timer’s remaining, an idle one with no end, a finish time that is no date, a span that is no span', () => {
    const hass = fakeHass({
      states: {
        'timer.pasta': entity('timer.pasta', 'paused', {
          duration: '0:12:00',
          remaining: '0:04:30',
          finishes_at: 'soon',
        }),
        'timer.tea': entity('timer.tea', 'idle', {duration: '1 day, 2:00:00.5', remaining: 'later'}),
        'timer.bare': entity('timer.bare', 'idle', {}),
      },
    });
    const store = storeOf(hass, {});
    const [pasta, tea, bare] = readTimers(hass, store.config, store.names);
    expect([pasta.finishesAt, pasta.remaining, pasta.duration]).toEqual([null, 270, 720]);
    expect([tea.finishesAt, tea.remaining, tea.duration]).toEqual([null, null, 26 * 3600]);
    expect([bare.remaining, bare.duration, bare.areaId]).toEqual([null, null, null]);
  });
});

describe('Home Assistant’s spans and the clock face', () => {
  test.each([
    ['0:10:00', 600],
    ['0:00:07', 7],
    ['1:02:03', 3723],
    ['0:04:12.250000', 252],
    ['1 day, 0:00:00', 86400],
    ['2 days, 1:00:00', 176400],
    ['soon', null],
    ['10:00', null],
    [null, null],
  ])('%s is %s seconds', (text, seconds) => {
    expect(spanSeconds(text)).toBe(seconds);
  });

  test.each([
    [0, '0:00'],
    [7, '0:07'],
    [59.9, '0:59'],
    [60, '1:00'],
    [605, '10:05'],
    [3599, '59:59'],
    [3600, '1:00:00'],
    [3723, '1:02:03'],
    [-5, '0:00'],
  ])('%s seconds read %s', (seconds, face) => {
    expect(clockFace(seconds)).toBe(face);
  });
});

describe('the time left', () => {
  test('counts down from finishes_at at the instant it is asked, rounded up, and never below zero', () => {
    const timer = running(6 * MINUTE);
    expect(secondsLeft(timer, 'active', NOW)).toBe(360);
    expect(secondsLeft(timer, 'active', NOW + 1)).toBe(360);
    expect(secondsLeft(timer, 'active', NOW + 999)).toBe(360);
    expect(secondsLeft(timer, 'active', NOW + 1000)).toBe(359);
    expect(secondsLeft(timer, 'active', NOW + 6 * MINUTE - 400)).toBe(1);
    expect(secondsLeft(timer, 'active', NOW + 6 * MINUTE)).toBe(0);
    expect(secondsLeft(timer, 'active', NOW + 7 * MINUTE)).toBe(0);
  });

  test('a paused timer says its remaining; with none, its duration; idle and the unknown say nothing', () => {
    expect(secondsLeft(timerOf('paused', {remaining: 252}), 'paused', NOW + 99 * MINUTE)).toBe(252);
    expect(secondsLeft(timerOf('paused'), 'paused', NOW)).toBe(600);
    expect(secondsLeft(timerOf('idle'), 'idle', NOW)).toBeNull();
    expect(secondsLeft(timerOf('idle', {duration: null}), 'active', NOW)).toBeNull();
    expect(secondsLeft(timerOf('unavailable'), 'unavailable', NOW)).toBeNull();
  });

  test('until the entity agrees with a held command it says what the timer had: its remaining, else its duration, or the running count for a pause', () => {
    // started from idle: the whole duration, until the entity reports it running with its end
    expect(secondsLeft(timerOf('idle'), 'active', NOW)).toBe(600);
    // resumed from a pause: what it had left
    expect(secondsLeft(timerOf('paused', {remaining: 252}), 'active', NOW)).toBe(252);
    // paused while the entity still runs: what it has left now
    expect(secondsLeft(running(90 * SECOND), 'paused', NOW + 30 * SECOND)).toBe(60);
    expect(secondsLeft(timerOf('active'), 'paused', NOW)).toBe(600);
  });

  test('is counting from the start until the draw that says 0:00, when the entity runs it', () => {
    const timer = running(5 * SECOND);
    expect(isCounting(timer, none, NOW)).toBe(true);
    expect(isCounting(timer, none, NOW + 5 * SECOND)).toBe(true);
    expect(isCounting(timer, none, NOW + 7 * SECOND - 1)).toBe(true);
    expect(isCounting(timer, none, NOW + 7 * SECOND)).toBe(false);
    // not while idle, paused, held paused, running with no end, or held running before the entity says so
    expect(isCounting(timerOf('idle'), none, NOW)).toBe(false);
    expect(isCounting(timerOf('paused', {remaining: 60}), none, NOW)).toBe(false);
    expect(isCounting(timer, holding(deviceKeys.state(timer.id), 'paused'), NOW)).toBe(false);
    expect(isCounting(timerOf('active'), none, NOW)).toBe(false);
    expect(isCounting(timerOf('idle'), holding(deviceKeys.state('timer.x'), 'active'), NOW)).toBe(false);
  });
});

describe('a tile', () => {
  test('Idle, the time left, or the remaining, in both languages', () => {
    const idle = timerTile(timerOf('idle'), none, en, NOW);
    expect([idle.model.state, idle.model.kind, idle.model.active, idle.model.icon]).toEqual([
      'Idle',
      'Timer',
      false,
      'clock',
    ]);
    expect(timerTile(timerOf('idle'), none, fr, NOW).model.state).toBe('Inactif');
    expect(timerTile(timerOf('idle'), none, fr, NOW).model.kind).toBe('Minuteur');

    const live = timerTile(running(4 * MINUTE + 12 * SECOND), none, en, NOW);
    expect([live.model.state, live.model.active, live.model.counting, live.model.acts, live.model.tone]).toEqual([
      '4:12',
      true,
      true,
      true,
      'ok',
    ]);
    expect(timerTile(running(4 * MINUTE + 12 * SECOND), none, fr, NOW + 2 * SECOND).model.state).toBe('4:10');

    const paused = timerTile(timerOf('paused', {remaining: 252}), none, en, NOW);
    expect([
      paused.model.state,
      paused.model.kind,
      paused.model.active,
      paused.model.counting,
      paused.model.icon,
    ]).toEqual(['4:12', 'Timer · Paused', false, false, 'pause']);
    expect(timerTile(timerOf('paused', {remaining: 252}), none, fr, NOW).model.kind).toBe('Minuteur · En pause');
  });

  test('a timer that has run out says 0:00 and stays running until the entity says it is idle', () => {
    const over = running(-3 * SECOND);
    expect(timerTile(over, none, en, NOW).model.state).toBe('0:00');
    expect(timerTile(over, none, en, NOW).model.active).toBe(true);
    expect(timerTile(timerOf('idle'), none, en, NOW).model.state).toBe('Idle');
  });

  test('a tap starts an idle or paused timer and pauses a running one; nothing when it cannot be reached or is unknown', () => {
    expect(timerTile(timerOf('idle'), none, en, NOW).tap).toBe('start');
    expect(timerTile(timerOf('paused', {remaining: 5}), none, en, NOW).tap).toBe('start');
    expect(timerTile(running(MINUTE), none, en, NOW).tap).toBe('pause');
    expect(timerTile(timerOf('idle'), none, en, NOW).model.hint).toBe('Starts the timer');
    expect(timerTile(running(MINUTE), none, fr, NOW).model.hint).toBe('Met le minuteur en pause');
    const gone = timerTile(timerOf('unavailable'), none, en, NOW);
    expect([gone.tap, gone.model.acts, gone.model.unavailable, gone.model.hint]).toEqual([
      null,
      false,
      true,
      undefined,
    ]);
    const odd = timerTile(timerOf('stuck_fast'), none, en, NOW);
    expect([odd.tap, odd.model.state]).toEqual([null, 'Stuck fast']);
  });

  test('a held command shows at once: a started idle timer says its duration, a paused running one its time left, and the next tap reverses it', () => {
    const idle = timerOf('idle');
    const started = holding(deviceKeys.state(idle.id), 'active');
    expect(shownState(idle, started)).toBe('active');
    expect(timerTile(idle, started, en, NOW).model.state).toBe('10:00');
    expect(timerTile(idle, started, en, NOW).tap).toBe('pause');
    const timer = running(MINUTE);
    const paused = holding(deviceKeys.state(timer.id), 'paused');
    expect(timerTile(timer, paused, en, NOW + 10 * SECOND).model.state).toBe('0:50');
    expect(timerTile(timer, paused, en, NOW).tap).toBe('start');
    expect(timerTile(timer, holding(deviceKeys.state(timer.id), 'idle'), en, NOW).model.state).toBe('Idle');
    expect(stateWord('active', en)).toBe('Running');
    expect(stateWord('paused', fr)).toBe('En pause');
    expect(stateWord('idle', fr)).toBe('Inactif');
  });
});

describe('the sheet', () => {
  const enabled = (timer: TimerInputs, overlay: Overlay = none) =>
    timerSheet(timer, overlay, en, NOW).actions.map(a => [a.action, a.enabled] as [string, boolean]);

  test('Cancel is the one destructive action, since it throws the time left away', () => {
    expect(
      timerSheet(timerOf('active'), none, en, NOW)
        .actions.filter(a => a.destructive)
        .map(a => a.action),
    ).toEqual(['cancel']);
  });

  test('Start, Pause, Cancel and Finish, each enabled only when it would do something', () => {
    expect(timerSheet(timerOf('idle'), none, fr, NOW).actions.map(a => a.label)).toEqual([
      'Démarrer',
      'Pause',
      'Annuler',
      'Terminer',
    ]);
    expect(timerSheet(timerOf('idle'), none, en, NOW).actions.map(a => a.label)).toEqual([
      'Start',
      'Pause',
      'Cancel',
      'Finish',
    ]);
    expect(enabled(timerOf('idle'))).toEqual([
      ['start', true],
      ['pause', false],
      ['cancel', false],
      ['finish', false],
    ]);
    expect(enabled(running(MINUTE))).toEqual([
      ['start', false],
      ['pause', true],
      ['cancel', true],
      ['finish', true],
    ]);
    expect(enabled(timerOf('paused', {remaining: 9}))).toEqual([
      ['start', true],
      ['pause', false],
      ['cancel', true],
      ['finish', false],
    ]);
  });

  test('the state, the time left counting from now, and a held command’s effect', () => {
    const live = timerSheet(running(MINUTE + 5 * SECOND), none, en, NOW);
    expect([live.heading, live.state, live.left]).toEqual(['X', 'Running', '1:05']);
    expect(timerSheet(running(MINUTE + 5 * SECOND), none, fr, NOW + 5 * SECOND).left).toBe('1:00');
    expect(timerSheet(running(MINUTE), none, fr, NOW).state).toBe('En cours');
    const idle = timerSheet(timerOf('idle'), none, en, NOW);
    expect([idle.state, idle.left]).toEqual(['Idle', null]);
    const cancelled = timerSheet(running(MINUTE), holding(deviceKeys.state('timer.x'), 'idle'), en, NOW);
    expect([cancelled.state, cancelled.left, cancelled.actions.map(a => a.enabled)]).toEqual([
      'Idle',
      null,
      [true, false, false, false],
    ]);
  });

  test('unavailable says so and offers nothing', () => {
    const gone = timerSheet(timerOf('unavailable'), none, en, NOW);
    expect([gone.state, gone.left, gone.actions.every(a => !a.enabled)]).toEqual(['Unavailable', null, true]);
  });
});
