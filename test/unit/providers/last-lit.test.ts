// The house's memory of the last time it went dark: which lights turned off together, read from literal recorder rows.
import {describe, expect, test} from 'vitest';
import type {HistoryPoint} from '../../../src/core/ha.ts';
import type {HassEntities} from '../../../src/core/hass.ts';
import {GONE_DARK_WINDOW_MS, lastLit} from '../../../src/providers/last-lit.ts';

const T = (hhmm: string) => Date.parse(`2026-12-05T${hhmm}:00Z`);
const point = (state: string, at: string): HistoryPoint => ({state, lastChanged: T(at), lastUpdated: T(at)});
/** A light that was on from `from` and turned off at `to`. */
const onOff = (from: string, to: string) => [point('on', from), point('off', to)];
const NOW = T('23:00');
const DAY = 24 * 3_600_000;

describe('lastLit', () => {
  test('one light: the moment it went from on to off', () => {
    expect(lastLit({'light.a': onOff('18:00', '22:00')}, {}, ['light.a'], NOW, DAY)).toEqual({
      at: T('22:00'),
      lights: ['light.a'],
    });
  });

  test('the lights that went within ten minutes of the last one come back, the one from supper does not', () => {
    const history = {
      'light.a': onOff('18:00', '21:58'),
      'light.b': onOff('18:00', '22:03'),
      'light.c': onOff('18:00', '22:05'),
      'light.d': onOff('16:00', '18:00'),
    };
    const lit = lastLit(history, {}, ['light.a', 'light.b', 'light.c', 'light.d'], NOW, DAY);
    expect(lit).toEqual({at: T('22:05'), lights: ['light.a', 'light.b', 'light.c']});
  });

  test('the window is ten minutes, bounds included', () => {
    expect(GONE_DARK_WINDOW_MS).toBe(600_000);
    const history = {'light.a': onOff('18:00', '21:55'), 'light.b': onOff('18:00', '22:05')};
    expect(lastLit(history, {}, ['light.a', 'light.b'], NOW, DAY)?.lights).toEqual(['light.a', 'light.b']);
    const apart = {'light.a': onOff('18:00', '21:54'), 'light.b': onOff('18:00', '22:05')};
    expect(lastLit(apart, {}, ['light.a', 'light.b'], NOW, DAY)?.lights).toEqual(['light.b']);
  });

  test('a restart is no turn-off: unavailable to off, and a first point of off, are ignored', () => {
    const history = {
      'light.a': [point('on', '18:00'), point('unavailable', '21:00'), point('off', '21:02')],
      'light.b': [point('off', '21:30')],
      'light.c': onOff('18:00', '20:00'),
    };
    expect(lastLit(history, {}, ['light.a', 'light.b', 'light.c'], NOW, DAY)).toEqual({
      at: T('20:00'),
      lights: ['light.c'],
    });
  });

  test('a light whose last row still says on while it is off takes its live change as the turn-off', () => {
    const live = {'light.a': {state: 'off', last_changed: '2026-12-05T22:30:00Z'}} as unknown as HassEntities;
    const history = {'light.a': [point('on', '18:00')], 'light.b': onOff('18:00', '22:25')};
    expect(lastLit(history, live, ['light.a', 'light.b'], NOW, DAY)).toEqual({
      at: T('22:30'),
      lights: ['light.a', 'light.b'],
    });
    // a live light that is on is no turn-off
    const on = {'light.a': {state: 'on', last_changed: '2026-12-05T22:30:00Z'}} as unknown as HassEntities;
    expect(lastLit({'light.a': [point('on', '18:00')]}, on, ['light.a'], NOW, DAY)).toBeNull();
  });

  test('null when the last turn-off is older than the memory, or there is none', () => {
    expect(lastLit({'light.a': onOff('18:00', '22:00')}, {}, ['light.a'], NOW, 30 * 60_000)).toBeNull();
    expect(lastLit({'light.a': onOff('18:00', '22:00')}, {}, ['light.a'], NOW, 3_600_000)).not.toBeNull();
    expect(lastLit({}, {}, ['light.a'], NOW, DAY)).toBeNull();
    expect(lastLit({'light.a': []}, {}, ['light.a'], NOW, DAY)).toBeNull();
    expect(lastLit({'light.a': onOff('18:00', '22:00')}, {}, [], NOW, DAY)).toBeNull();
  });
});
